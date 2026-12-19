"""Sandboxed code runner (ADR-006, Q-10 answered: rootless Docker).

The learner's code runs only in a throwaway container started through the Docker CLI, and only
when the Docker daemon the CLI talks to reports itself as rootless. With a root daemon, anything
that escapes the container is root on this computer, so the runner refuses rather than downgrades.

Container limits: no network, read-only root filesystem, the code folder mounted read-only, a small
non-executable /tmp, an unprivileged user, all capabilities dropped, no privilege escalation,
256 MB memory without swap, 1 CPU, 64 processes, a wall-clock limit, and output capped. The host's
Docker socket is never mounted.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app.labs.automation import HARNESS_FILES, LAB_DIR

RESULT_MARKER = "@@QA_RUNNER_RESULT@@"
TIME_LIMIT_S = 20
MAX_CODE_BYTES = 20_000
MAX_OUTPUT_CHARS = 20_000
STATUS_TTL_S = 30

ExecFn = Callable[..., subprocess.CompletedProcess]

SETUP_STEPS = (
    "sudo apt-get install -y uidmap docker-ce-rootless-extras fuse-overlayfs",
    "sudo mkdir -p /etc/systemd/system/user@.service.d",
    "printf '[Service]\\nDelegate=cpu cpuset io memory pids\\n' | sudo tee /etc/systemd/system/user@.service.d/delegate.conf",
    "sudo systemctl daemon-reload   # then log out and back in",
    "dockerd-rootless-setuptool.sh install",
    "systemctl --user enable --now docker",
    "docker context use rootless",
    "docker pull python:3.12-slim",
)


@dataclass
class RunnerConfig:
    docker: str = "docker"
    image: str = "python:3.12-slim"
    enabled: bool = True

    @classmethod
    def from_env(cls, env) -> RunnerConfig:
        return cls(
            docker=env.get("QA_COMPANION_DOCKER") or "docker",
            image=env.get("QA_COMPANION_RUNNER_IMAGE") or "python:3.12-slim",
            enabled=(env.get("QA_COMPANION_RUNNER") or "on").lower() != "off",
        )


class RunnerUnavailable(RuntimeError):
    def __init__(self, status: dict):
        super().__init__(status["reason"])
        self.status = status


def _status(state: str, reason: str, available: bool = False) -> dict:
    return {
        "available": available,
        "state": state,
        "reason": reason,
        "decision": "Q-10",
        "setup": list(SETUP_STEPS),
    }


class Runner:
    def __init__(self, config: RunnerConfig, work_root: Path, exec_fn: ExecFn = subprocess.run):
        self.config = config
        self.work_root = work_root
        self.exec_fn = exec_fn
        self._cached: tuple[float, dict] | None = None

    # ---- availability -----------------------------------------------------------------

    def _docker(self, *args: str, timeout: float = 10) -> subprocess.CompletedProcess:
        return self.exec_fn(
            [self.config.docker, *args], capture_output=True, text=True, timeout=timeout, check=False
        )

    def check(self) -> dict:
        c = self.config
        if not c.enabled:
            return _status("turned_off", "The code runner is turned off (QA_COMPANION_RUNNER=off).")
        if shutil.which(c.docker) is None and not Path(c.docker).is_file():
            return _status(
                "docker_missing", "Docker is not installed, so code cannot be run safely. Other labs work."
            )
        try:
            info = self._docker("info", "--format", "{{json .SecurityOptions}}")
        except (OSError, subprocess.TimeoutExpired):
            return _status(
                "daemon_unreachable", "Docker did not answer. Is the rootless Docker service running?"
            )
        if info.returncode != 0:
            return _status(
                "daemon_unreachable",
                "Docker is installed but its service is not reachable. Start rootless Docker: "
                "systemctl --user start docker",
            )
        try:
            options = json.loads(info.stdout.strip() or "[]") or []
        except json.JSONDecodeError:
            options = []
        if not any("name=rootless" in str(o) for o in options):
            return _status(
                "not_rootless",
                "Docker is running as root. Code is only run through rootless Docker (decision Q-10), because "
                "anything that escapes a root container is root on this computer. Set up rootless Docker "
                "and switch to it with: docker context use rootless",
            )
        image = self._docker("image", "inspect", "--format", "{{.Id}}", c.image)
        if image.returncode != 0:
            return _status(
                "image_missing",
                f"Rootless Docker is ready, but the image {c.image} is not on this computer. Download it once "
                f"with: docker pull {c.image} (code runs with no network, so it cannot be pulled during a run).",
            )
        return _status("available", "Rootless Docker is ready. Code runs in a locked-down container.", True)

    def status(self, fresh: bool = False) -> dict:
        now = time.monotonic()
        if fresh or self._cached is None or now - self._cached[0] > STATUS_TTL_S:
            self._cached = (now, self.check())
        return self._cached[1]

    # ---- running ----------------------------------------------------------------------

    def docker_command(self, workdir: Path, name: str) -> list[str]:
        return [
            self.config.docker, "run", "--rm", "--name", name,
            "--network", "none",
            "--read-only",
            "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=16m",  # noqa: S108 - a path inside the container
            "--memory", "256m", "--memory-swap", "256m",
            "--cpus", "1",
            "--pids-limit", "64",
            "--ulimit", "nofile=256:256",
            "--user", "65534:65534",
            "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges",
            "--env", "PYTHONDONTWRITEBYTECODE=1",
            "--volume", f"{workdir}:/work:ro",
            "--workdir", "/work",
            "--entrypoint", "python",
            self.config.image,
            "-B", "-E", "-s", "/work/harness.py",
        ]  # fmt: skip

    def run_tests(self, code: str) -> dict:
        if len(code.encode()) > MAX_CODE_BYTES:
            raise ValueError(f"The test file is larger than {MAX_CODE_BYTES // 1000} KB.")
        status = self.status(fresh=True)
        if not status["available"]:
            raise RunnerUnavailable(status)
        self.work_root.mkdir(parents=True, exist_ok=True, mode=0o700)
        workdir = Path(tempfile.mkdtemp(dir=self.work_root, prefix="run-"))
        name = f"qa-companion-run-{uuid.uuid4().hex[:12]}"
        try:
            os.chmod(workdir, 0o755)  # noqa: S103 - readable by the container's unprivileged user, never writable
            for f in HARNESS_FILES:
                shutil.copyfile(LAB_DIR / f, workdir / f)
                os.chmod(workdir / f, 0o644)
            (workdir / "test_user.py").write_text(code, encoding="utf-8")
            os.chmod(workdir / "test_user.py", 0o644)
            started = time.monotonic()
            try:
                proc = self.exec_fn(
                    self.docker_command(workdir, name),
                    capture_output=True,
                    text=True,
                    timeout=TIME_LIMIT_S,
                    check=False,
                )
            except OSError as exc:
                return {"outcome": "crashed", "message": f"Docker could not be started: {exc}", "output": ""}
            except subprocess.TimeoutExpired:
                self._docker("kill", name, timeout=10)
                return {
                    "outcome": "timeout",
                    "message": f"Stopped after {TIME_LIMIT_S} seconds.",
                    "output": "",
                }
            duration_ms = int((time.monotonic() - started) * 1000)
        finally:
            shutil.rmtree(workdir, ignore_errors=True)
        return parse_output(proc, duration_ms)


def parse_output(proc: subprocess.CompletedProcess, duration_ms: int) -> dict:
    lines = (proc.stdout or "").splitlines()
    marker = [ln for ln in lines if ln.startswith(RESULT_MARKER)]
    shown = "\n".join(ln for ln in lines if not ln.startswith(RESULT_MARKER))
    output = (shown + ("\n" + proc.stderr if proc.stderr else "")).strip()[:MAX_OUTPUT_CHARS]
    if not marker:
        oom = proc.returncode == 137
        err = (proc.stderr or "").lower()
        if oom:
            message = "The run stopped: it used more than 256 MB of memory."
        elif "cgroup" in err or "nanocpus" in err:
            message = (
                "Docker could not apply the CPU or memory limits. Rootless Docker needs cgroup delegation: see the "
                "setup steps (the Delegate= line), then log out and back in."
            )
        else:
            message = "The run ended without results."
        return {
            "outcome": "crashed",
            "message": message,
            "output": output,
            "duration_ms": duration_ms,
        }
    try:
        variants = json.loads(marker[-1][len(RESULT_MARKER) :])
    except json.JSONDecodeError:
        return {"outcome": "crashed", "message": "The results could not be read.", "output": output}
    return {**score(variants), "output": output, "duration_ms": duration_ms}


def score(variants: list[dict]) -> dict:
    by = {v.get("variant"): v for v in variants if isinstance(v, dict)}
    ref = by.get("reference", {})
    if ref.get("load_error"):
        return {"outcome": "load_error", "message": ref["load_error"], "reference": ref, "variants": []}
    problems = int(ref.get("failures", 0)) + int(ref.get("errors", 0))
    valid = int(ref.get("tests", 0)) > 0 and problems == 0
    defects = []
    for i, key in enumerate(("B1", "B2", "B3", "B4"), 1):
        v = by.get(key, {})
        failed = int(v.get("failures", 0)) + int(v.get("errors", 0))
        defects.append({"label": f"Variant {i}", "id": key, "caught": valid and failed > 0})
    caught = sum(d["caught"] for d in defects)
    if int(ref.get("tests", 0)) == 0:
        message = "No tests ran. Test methods must start with test_ inside a unittest.TestCase class."
    elif not valid:
        message = (
            f"{problems} of your tests fail on the correct implementation, so they are wrong (or test something "
            "the rules do not say). Fix them first: a test that fails on correct code catches nothing."
        )
    else:
        message = f"Your tests catch {caught} of {len(defects)} planted defects."
    return {
        "outcome": "ok" if valid else "invalid_tests",
        "message": message,
        "tests_run": int(ref.get("tests", 0)),
        "reference": {
            "failures": int(ref.get("failures", 0)),
            "errors": int(ref.get("errors", 0)),
            "detail": ref.get("detail", ""),
        },
        "caught": caught if valid else 0,
        "total": len(defects),
        "variants": [{"label": d["label"], "caught": d["caught"]} for d in defects],
    }
