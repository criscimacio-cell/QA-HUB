"""My tools: the user's own tools, shown in the Toolbox and run unchanged.

Tools live OUTSIDE the repository, in `<data dir>/my-tools/<tool id>/`, each with a `qa-tool.json`
manifest, so work tools are never committed to the (public) repository. Three kinds:

- page:   a static HTML tool (index.html + its files). Served from a separate local origin
          (127.0.0.1:<port + 1>) and shown in a frame, so it keeps its own browser storage but
          cannot read QA Companion's data or API.
- script: a command-line program (usually Python). The app shows a form for its inputs, runs the
          original file unchanged in a fresh work folder, and offers the files it wrote.
- server: a tool with its own local web server (e.g. a FastAPI app, `php -S`). The app starts and
          stops it on request and shows it in a frame.

Commands are argument lists, never passed to a shell; user values only fill placeholders.
Nothing here sends data off this computer, and script output is never written to the app log.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

MANIFEST = "qa-tool.json"
TOOL_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")
PLACEHOLDER = re.compile(r"\{([a-z_][a-z0-9_]*)\}")
BUILTIN_PLACEHOLDERS = {"tool_dir", "work", "port"}
MAX_OUTPUT_CHARS = 200_000
RUN_KEEP_DAYS = 7


class ToolInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: Annotated[str, Field(pattern=r"^[a-z_][a-z0-9_]*$")]
    label: Annotated[str, Field(min_length=1, max_length=120)]
    type: Literal["file", "folder", "text", "number", "select"]
    help: str = ""
    optional: bool = False
    default: str | None = None
    accept: str | None = None  # file inputs: e.g. ".xml" or ".zip"
    save_as: str | None = None  # file inputs: exact file name the program expects in its work folder
    options: list[str] = []  # select inputs


class ConditionalArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    if_: Annotated[str, Field(alias="if")]
    args: list[str]


class Manifest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, Field(min_length=1, max_length=80)]
    description: str = ""
    kind: Literal["page", "script", "server"]
    # page
    entry: str = "index.html"
    # script and server
    command: list[str | ConditionalArgs] = []
    python_packages: list[Annotated[str, Field(pattern=r"^[A-Za-z0-9_.\-\[\],<>=!~ ]+$")]] = []
    inputs: list[ToolInput] = []
    timeout_seconds: Annotated[int, Field(ge=5, le=3600)] = 600
    requires: list[str] = []  # programs that must be installed, e.g. ["php"]
    cwd: str | None = None  # server: folder to start in (default: the tool folder); "~" allowed
    # server
    port: Annotated[int, Field(ge=1024, le=65535)] | None = None
    path: str = "/"
    notes: str = ""


@dataclass
class Tool:
    id: str
    folder: Path
    manifest: Manifest | None
    problems: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return self.manifest is not None and not self.problems


def tools_dir(data_dir: Path) -> Path:
    return data_dir / "my-tools"


def runs_dir(data_dir: Path) -> Path:
    return data_dir / "my-tools-runs"


def _expand(value: str) -> str:
    return str(Path(value).expanduser()) if value.startswith("~") else value


def _placeholders(manifest: Manifest) -> set[str]:
    found: set[str] = set()
    for part in manifest.command:
        texts = [part] if isinstance(part, str) else part.args
        for t in texts:
            found.update(PLACEHOLDER.findall(t))
    return found


def _check(tool_id: str, folder: Path, m: Manifest) -> list[str]:
    problems: list[str] = []
    input_ids = {i.id for i in m.inputs}
    if len(input_ids) != len(m.inputs):
        problems.append("Two inputs have the same id.")
    if m.kind == "page":
        entry = (folder / m.entry).resolve()
        if folder.resolve() not in entry.parents or not entry.is_file():
            problems.append(f"The page {m.entry!r} is not in the tool folder.")
    else:
        if not m.command:
            problems.append("No command given.")
        unknown = _placeholders(m) - input_ids - BUILTIN_PLACEHOLDERS
        if unknown:
            problems.append("Unknown placeholders in the command: " + ", ".join(sorted(unknown)))
        for part in m.command:
            if not isinstance(part, str) and part.if_ not in input_ids:
                problems.append(f"Command condition refers to unknown input {part.if_!r}.")
    if m.kind == "server" and m.port is None:
        problems.append("A server tool needs a port.")
    if m.kind != "script" and m.inputs:
        problems.append("Only script tools take inputs.")
    for i in m.inputs:
        if i.type == "select" and not i.options:
            problems.append(f"Input {i.id!r} is a select without options.")
        if i.save_as and ("/" in i.save_as or "\\" in i.save_as or i.save_as.startswith(".")):
            problems.append(f"Input {i.id!r}: save_as must be a plain file name.")
    for program in m.requires:
        if not _which(program):
            problems.append(f"Needs {program!r}, which is not installed or not found.")
    if m.kind == "server" and m.cwd and not Path(_expand(m.cwd)).is_dir():
        problems.append(f"The folder {m.cwd!r} does not exist. Edit 'cwd' in {MANIFEST}.")
    first = m.command[0] if m.command and isinstance(m.command[0], str) else None
    if first and first != "python" and "{" not in first and not _which(_expand(first)):
        problems.append(f"The program {first!r} was not found.")
    if first == "python" and m.python_packages and not shutil.which("uv"):
        problems.append("Needs uv to install its Python packages (uv was not found).")
    return problems


def _which(program: str) -> str | None:
    if os.sep in program:
        return program if os.access(program, os.X_OK) else None
    return shutil.which(program)


def load_tools(data_dir: Path) -> list[Tool]:
    base = tools_dir(data_dir)
    if not base.is_dir():
        return []
    tools: list[Tool] = []
    for folder in sorted(p for p in base.iterdir() if p.is_dir()):
        tool_id = folder.name
        if not TOOL_ID.match(tool_id) or tool_id == "runs":
            continue  # hidden or oddly named folders are ignored ("runs" is an API path)
        mpath = folder / MANIFEST
        if not mpath.is_file():
            tools.append(Tool(tool_id, folder, None, [f"No {MANIFEST} in this folder."]))
            continue
        try:
            manifest = Manifest.model_validate(json.loads(mpath.read_text(encoding="utf-8")))
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            tools.append(Tool(tool_id, folder, None, [f"{MANIFEST} is not valid JSON: {exc}"]))
            continue
        except ValidationError as exc:
            msgs = [f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors()]
            tools.append(Tool(tool_id, folder, None, [f"{MANIFEST}: " + "; ".join(msgs)]))
            continue
        tools.append(Tool(tool_id, folder, manifest, _check(tool_id, folder, manifest)))
    return tools


def get_tool(data_dir: Path, tool_id: str) -> Tool | None:
    if not TOOL_ID.match(tool_id) or tool_id == "runs":
        return None
    return next((t for t in load_tools(data_dir) if t.id == tool_id), None)


# ---- Building a command ------------------------------------------------------------------------


class InputError(ValueError):
    pass


def _fill(text: str, values: dict[str, str]) -> str:
    return PLACEHOLDER.sub(lambda m: values[m.group(1)], text)


def build_argv(tool: Tool, values: dict[str, str], work: Path | None, port: int | None) -> list[str]:
    """The program and its arguments. Each value becomes (part of) one argument: no shell."""
    m = tool.manifest
    assert m is not None
    filled = {"tool_dir": str(tool.folder), "work": str(work or ""), "port": str(port or "")} | values
    argv: list[str] = []
    for part in m.command:
        if isinstance(part, str):
            argv.append(_expand(_fill(part, filled)))
        elif values.get(part.if_, "").strip():
            argv.extend(_fill(a, filled) for a in part.args)
    if argv and argv[0] == "python":
        uv = shutil.which("uv")
        if uv:
            with_args = [x for p in m.python_packages for x in ("--with", p)]
            argv = [uv, "run", "--no-project", "--quiet", *with_args, "python", *argv[1:]]
        else:
            argv = [sys.executable, *argv[1:]]
    return argv


def _child_env() -> dict[str, str]:
    """The tool runs with the user's environment minus QA Companion's own settings and venv."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("QA_COMPANION_")}
    for k in ("VIRTUAL_ENV", "UV_PROJECT_ENVIRONMENT", "PYTHONPATH", "PYTHONHOME"):
        env.pop(k, None)
    env["PYTHONIOENCODING"] = "utf-8"
    return env


def check_values(tool: Tool, values: dict[str, str], uploaded: dict[str, str]) -> dict[str, str]:
    """Validate the form values; file inputs are taken from `uploaded` (input id -> saved path)."""
    m = tool.manifest
    assert m is not None
    out: dict[str, str] = {}
    for i in m.inputs:
        if i.type == "file":
            v = uploaded.get(i.id, "")
        else:
            v = str(values.get(i.id, "") or "").strip()
            if not v and i.default is not None:
                v = i.default
        if not v:
            if i.optional:
                out[i.id] = ""
                continue
            raise InputError(f"{i.label}: required.")
        if i.type == "folder":
            p = Path(v).expanduser()
            if not p.is_dir():
                raise InputError(f"{i.label}: the folder {v!r} does not exist on this computer.")
            v = str(p.resolve())
        elif i.type == "number" and not re.fullmatch(r"-?\d+(\.\d+)?", v):
            raise InputError(f"{i.label}: enter a number.")
        elif i.type == "select" and v not in i.options:
            raise InputError(f"{i.label}: choose one of the options.")
        elif "\x00" in v:
            raise InputError(f"{i.label}: contains a NUL character.")
        out[i.id] = v
    return out


# ---- Script runs -------------------------------------------------------------------------------


@dataclass
class RunResult:
    exit_code: int | None
    timed_out: bool
    duration_ms: int
    stdout: str
    stderr: str


def _cap(text: str) -> str:
    return text if len(text) <= MAX_OUTPUT_CHARS else text[:MAX_OUTPUT_CHARS] + "\n… (output cut off)"


def run_script(tool: Tool, argv: list[str], work: Path) -> RunResult:
    m = tool.manifest
    assert m is not None
    start = time.monotonic()
    proc = subprocess.Popen(  # noqa: S603 - argv from the user's own manifest, no shell
        argv,
        cwd=work,
        env=_child_env(),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        start_new_session=True,
    )
    timed_out = False
    try:
        out, err = proc.communicate(timeout=m.timeout_seconds)
    except subprocess.TimeoutExpired:
        timed_out = True
        _kill_group(proc)
        out, err = proc.communicate()
    return RunResult(
        exit_code=None if timed_out else proc.returncode,
        timed_out=timed_out,
        duration_ms=int((time.monotonic() - start) * 1000),
        stdout=_cap(out.decode("utf-8", "replace")),
        stderr=_cap(err.decode("utf-8", "replace")),
    )


def list_outputs(work: Path, inputs: set[str]) -> list[dict[str, Any]]:
    files = []
    for p in sorted(work.rglob("*")):
        if p.is_file() and not p.is_symlink():
            rel = p.relative_to(work).as_posix()
            if rel not in inputs:
                files.append({"path": rel, "size_bytes": p.stat().st_size})
    return files


def safe_output_path(work: Path, rel: str) -> Path | None:
    p = (work / rel).resolve()
    if work.resolve() not in p.parents or not p.is_file():
        return None
    return p


def clean_old_runs(data_dir: Path, now: float | None = None) -> int:
    base = runs_dir(data_dir)
    if not base.is_dir():
        return 0
    cutoff = (now or time.time()) - RUN_KEEP_DAYS * 86400
    removed = 0
    for d in base.iterdir():
        if d.is_dir() and d.name != "servers" and d.stat().st_mtime < cutoff:
            shutil.rmtree(d, ignore_errors=True)
            removed += 1
    return removed


# ---- Server tools ------------------------------------------------------------------------------


def port_open(port: int, host: str = "127.0.0.1") -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.3)
        return s.connect_ex((host, port)) == 0


def _kill_group(proc: subprocess.Popen) -> None:
    try:
        os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=5)
    except (ProcessLookupError, PermissionError):
        pass
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass


class ServerError(RuntimeError):
    pass


class ServerManager:
    """Starts and stops server tools. Only servers started here are ever stopped here."""

    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.procs: dict[str, subprocess.Popen] = {}

    def log_path(self, tool_id: str) -> Path:
        d = runs_dir(self.data_dir) / "servers"
        d.mkdir(parents=True, exist_ok=True, mode=0o700)
        return d / f"{tool_id}.log"

    def status(self, tool: Tool) -> dict[str, Any]:
        m = tool.manifest
        assert m is not None and m.port is not None
        proc = self.procs.get(tool.id)
        if proc is not None and proc.poll() is not None:
            self.procs.pop(tool.id, None)
            proc = None
        running = port_open(m.port)
        return {
            "running": running,
            "started_here": proc is not None,
            "url": f"http://127.0.0.1:{m.port}{m.path}",
        }

    def start(self, tool: Tool, wait_seconds: float = 30.0) -> dict[str, Any]:
        m = tool.manifest
        assert m is not None and m.port is not None
        if port_open(m.port):
            return self.status(tool)  # already running (here, or started by the user)
        argv = build_argv(tool, {}, None, m.port)
        cwd = Path(_expand(m.cwd)) if m.cwd else tool.folder
        log = self.log_path(tool.id).open("wb")
        try:
            proc = subprocess.Popen(  # noqa: S603 - argv from the user's own manifest, no shell
                argv,
                cwd=cwd,
                env=_child_env(),
                stdin=subprocess.DEVNULL,
                stdout=log,
                stderr=subprocess.STDOUT,
                start_new_session=True,
            )
        except OSError as exc:
            raise ServerError(f"Could not start: {exc}") from exc
        finally:
            log.close()
        self.procs[tool.id] = proc
        deadline = time.monotonic() + wait_seconds
        while time.monotonic() < deadline:
            if proc.poll() is not None:
                self.procs.pop(tool.id, None)
                raise ServerError(
                    f"It stopped right away (exit code {proc.returncode}). Last lines of its log:\n"
                    + self.tail(tool.id)
                )
            if port_open(m.port):
                return self.status(tool)
            time.sleep(0.25)
        raise ServerError(
            f"It did not answer on port {m.port} within {int(wait_seconds)} seconds.\n" + self.tail(tool.id)
        )

    def stop(self, tool: Tool) -> dict[str, Any]:
        proc = self.procs.pop(tool.id, None)
        if proc is not None:
            _kill_group(proc)
        return self.status(tool)

    def stop_all(self) -> None:
        for tool_id in list(self.procs):
            proc = self.procs.pop(tool_id)
            _kill_group(proc)

    def tail(self, tool_id: str, lines: int = 30) -> str:
        p = self.log_path(tool_id)
        if not p.is_file():
            return ""
        return "\n".join(p.read_text("utf-8", "replace").splitlines()[-lines:])
