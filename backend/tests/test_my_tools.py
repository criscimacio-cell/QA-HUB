"""My tools: the user's own page, script and server tools (synthetic tools only)."""

from __future__ import annotations

import json
import socket
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.services import my_tools as svc
from app.tools_server import build_tools_app

from .conftest import BASE_URL, make_config

SCRIPT = """\
import pathlib, sys
args = sys.argv[1:]
print("args:", args)
src = pathlib.Path(args[0])
out = pathlib.Path(args[1])
out.mkdir(parents=True, exist_ok=True)
(out / "upper.txt").write_text(src.read_text().upper())
print("warned", file=sys.stderr)
sys.exit(3 if "--fail" in args else 0)
"""


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def add_tool(
    data_dir: Path, tool_id: str, manifest: dict | str | None, files: dict[str, str] | None = None
) -> Path:
    folder = svc.tools_dir(data_dir) / tool_id
    folder.mkdir(parents=True, exist_ok=True)
    for name, text in (files or {}).items():
        (folder / name).write_text(text)
    if manifest is not None:
        text = manifest if isinstance(manifest, str) else json.dumps(manifest)
        (folder / svc.MANIFEST).write_text(text)
    return folder


def script_manifest(**over) -> dict:
    m = {
        "name": "Upper",
        "kind": "script",
        # The test's own interpreter, so the test does not depend on uv or network.
        "command": [
            sys.executable,
            "{tool_dir}/upper.py",
            "{src}",
            "{work}/out",
            {"if": "mode", "args": ["--mode", "{mode}"]},
            {"if": "fail", "args": ["--fail"]},
        ],
        "inputs": [
            {"id": "src", "label": "Text file", "type": "file", "accept": ".txt"},
            {"id": "mode", "label": "Mode", "type": "select", "options": ["a", "b"], "optional": True},
            {"id": "fail", "label": "Fail", "type": "text", "optional": True},
        ],
    }
    m.update(over)
    return m


@pytest.fixture
def setup(tmp_path):
    config = make_config(tmp_path)
    app = create_app(config)
    app.state.tools_port = 8766
    with TestClient(app, base_url=BASE_URL) as client:
        yield client, config.data_dir


# ---- Loading and checking manifests ------------------------------------------------------------


def test_no_folder_means_no_tools(setup):
    client, data_dir = setup
    r = client.get("/api/v1/my-tools")
    assert r.status_code == 200
    assert r.json() == {"folder": str(svc.tools_dir(data_dir)), "items": []}


def test_lists_page_script_and_server_tools(setup):
    client, data_dir = setup
    add_tool(data_dir, "page-a", {"name": "Page A", "kind": "page"}, {"index.html": "<p>hi</p>"})
    add_tool(data_dir, "upper", script_manifest(), {"upper.py": SCRIPT})
    add_tool(
        data_dir,
        "srv",
        {
            "name": "Srv",
            "kind": "server",
            "command": [sys.executable, "-m", "http.server", "{port}"],
            "port": 9999,
        },
    )
    items = {t["id"]: t for t in client.get("/api/v1/my-tools").json()["items"]}
    assert set(items) == {"page-a", "upper", "srv"}
    assert all(t["problems"] == [] for t in items.values()), items
    assert items["page-a"]["page_url"] == "http://127.0.0.1:8766/page-a/index.html"
    assert [i["id"] for i in items["upper"]["inputs"]] == ["src", "mode", "fail"]
    assert "save_as" not in items["upper"]["inputs"][0]
    assert items["srv"]["port"] == 9999


@pytest.mark.parametrize(
    ("manifest", "files", "expected"),
    [
        (None, {}, "No qa-tool.json"),
        ("{not json", {}, "not valid JSON"),
        ({"name": "X", "kind": "rocket"}, {}, "kind"),
        ({"name": "X", "kind": "page", "entry": "../secret.html"}, {}, "not in the tool folder"),
        ({"name": "X", "kind": "page"}, {}, "not in the tool folder"),
        ({"name": "X", "kind": "script", "command": ["python", "{nope}"]}, {}, "Unknown placeholders"),
        ({"name": "X", "kind": "script"}, {}, "No command"),
        ({"name": "X", "kind": "server", "command": ["python"]}, {}, "needs a port"),
        ({"name": "X", "kind": "script", "command": ["no-such-program-qa"]}, {}, "was not found"),
        (
            {"name": "X", "kind": "server", "command": ["python"], "port": 9000, "requires": ["no-such-qa"]},
            {},
            "Needs",
        ),
        (
            {"name": "X", "kind": "server", "command": ["python"], "port": 9000, "cwd": "/no/such/dir"},
            {},
            "does not exist",
        ),
        (
            {
                "name": "X",
                "kind": "script",
                "command": ["python", "{a}"],
                "inputs": [{"id": "a", "label": "A", "type": "file", "save_as": "../x"}],
            },
            {},
            "plain file name",
        ),
        (
            {"name": "X", "kind": "script", "command": ["python", {"if": "zz", "args": ["-z"]}]},
            {},
            "unknown input",
        ),
    ],
)
def test_broken_manifests_are_listed_with_a_reason(setup, manifest, files, expected):
    client, data_dir = setup
    add_tool(data_dir, "broken", manifest, files)
    [item] = client.get("/api/v1/my-tools").json()["items"]
    assert any(expected in p for p in item["problems"]), item["problems"]
    # A broken tool cannot be run.
    assert client.post("/api/v1/my-tools/broken/runs").status_code in {409}


def test_odd_folder_names_are_ignored(setup):
    client, data_dir = setup
    for name in (".hidden", "Upper Case", "runs"):
        (svc.tools_dir(data_dir) / name).mkdir(parents=True)
    assert client.get("/api/v1/my-tools").json()["items"] == []


def test_page_tools_need_the_tools_port(tmp_path):
    config = make_config(tmp_path)
    add_tool(config.data_dir, "page-a", {"name": "Page A", "kind": "page"}, {"index.html": "x"})
    with TestClient(create_app(config), base_url=BASE_URL) as client:  # tools_port stays None
        [item] = client.get("/api/v1/my-tools").json()["items"]
    assert item["page_url"] is None
    assert any("tools port" in p for p in item["problems"])


# ---- Commands --------------------------------------------------------------------------------


def test_build_argv_fills_placeholders_and_conditional_args(tmp_path):
    folder = add_tool(tmp_path, "upper", script_manifest(), {"upper.py": SCRIPT})
    tool = svc.get_tool(tmp_path, "upper")
    assert tool is not None and tool.ok
    work = tmp_path / "w"
    argv = svc.build_argv(tool, {"src": "/x/a b.txt; rm -rf ~", "mode": "", "fail": ""}, work, None)
    # One value stays one argument (no shell), and empty optional inputs drop their arguments.
    assert argv == [sys.executable, f"{folder}/upper.py", "/x/a b.txt; rm -rf ~", f"{work}/out"]
    argv = svc.build_argv(tool, {"src": "s", "mode": "b", "fail": "y"}, work, None)
    assert argv[-3:] == ["--mode", "b", "--fail"]


def test_python_runs_through_uv_with_the_listed_packages(tmp_path, monkeypatch):
    add_tool(
        tmp_path,
        "p",
        {
            "name": "P",
            "kind": "script",
            "command": ["python", "{tool_dir}/x.py"],
            "python_packages": ["openpyxl"],
        },
        {"x.py": ""},
    )
    tool = svc.get_tool(tmp_path, "p")
    monkeypatch.setattr(svc.shutil, "which", lambda name: "/usr/bin/uv" if name == "uv" else None)
    argv = svc.build_argv(tool, {}, tmp_path, None)
    assert argv[:6] == ["/usr/bin/uv", "run", "--no-project", "--quiet", "--with", "openpyxl"]
    assert argv[6] == "python"


def test_check_values(tmp_path):
    folder_input = {"id": "root", "label": "Root", "type": "folder"}
    number_input = {"id": "n", "label": "N", "type": "number", "optional": True}
    sel = {"id": "s", "label": "S", "type": "select", "options": ["x", "y"], "default": "x"}
    add_tool(
        tmp_path,
        "t",
        {
            "name": "T",
            "kind": "script",
            "command": [sys.executable],
            "inputs": [folder_input, number_input, sel],
        },
    )
    tool = svc.get_tool(tmp_path, "t")
    assert tool is not None and tool.ok, tool and tool.problems
    with pytest.raises(svc.InputError, match="required"):
        svc.check_values(tool, {}, {})
    with pytest.raises(svc.InputError, match="does not exist"):
        svc.check_values(tool, {"root": "/no/such/folder"}, {})
    with pytest.raises(svc.InputError, match="number"):
        svc.check_values(tool, {"root": str(tmp_path), "n": "5; rm"}, {})
    with pytest.raises(svc.InputError, match="options"):
        svc.check_values(tool, {"root": str(tmp_path), "s": "z"}, {})
    ok = svc.check_values(tool, {"root": str(tmp_path), "n": "5000"}, {})
    assert ok == {"root": str(tmp_path.resolve()), "n": "5000", "s": "x"}


# ---- Running a script tool through the API -----------------------------------------------------


def test_script_run_lifecycle(setup):
    client, data_dir = setup
    add_tool(data_dir, "upper", script_manifest(), {"upper.py": SCRIPT})
    run_id = client.post("/api/v1/my-tools/upper/runs").json()["run_id"]
    # Only the last part of the name is kept.
    r = client.put(
        f"/api/v1/my-tools/runs/{run_id}/inputs/src",
        params={"name": "../../notes.txt"},
        content=b"hello qa",
        headers={"content-type": "application/octet-stream"},
    )
    assert r.status_code == 200 and r.json()["file"] == "notes.txt"
    r = client.post(f"/api/v1/my-tools/runs/{run_id}/start", json={"values": {"mode": "a"}})
    assert r.status_code == 200, r.text
    res = r.json()
    assert res["exit_code"] == 0 and res["timed_out"] is False
    assert "--mode" in res["stdout"] and res["stderr"].strip() == "warned"
    assert res["outputs"] == [{"path": "out/upper.txt", "size_bytes": 8}]  # the uploaded input is not listed
    f = client.get(f"/api/v1/my-tools/runs/{run_id}/file", params={"path": "out/upper.txt"})
    assert f.status_code == 200 and f.content == b"HELLO QA"
    z = client.get(f"/api/v1/my-tools/runs/{run_id}/zip")
    assert z.status_code == 200 and z.headers["content-type"] == "application/zip"
    # Cannot be started twice or given new files after it started.
    assert client.post(f"/api/v1/my-tools/runs/{run_id}/start", json={"values": {}}).status_code == 409
    assert (
        client.put(
            f"/api/v1/my-tools/runs/{run_id}/inputs/src", params={"name": "a.txt"}, content=b"x"
        ).status_code
        == 409
    )
    assert client.delete(f"/api/v1/my-tools/runs/{run_id}").status_code == 204
    assert client.get(f"/api/v1/my-tools/runs/{run_id}/zip").status_code == 404


def test_failing_script_reports_its_exit_code(setup):
    client, data_dir = setup
    add_tool(data_dir, "upper", script_manifest(), {"upper.py": SCRIPT})
    run_id = client.post("/api/v1/my-tools/upper/runs").json()["run_id"]
    client.put(f"/api/v1/my-tools/runs/{run_id}/inputs/src", params={"name": "a.txt"}, content=b"x")
    res = client.post(f"/api/v1/my-tools/runs/{run_id}/start", json={"values": {"fail": "yes"}}).json()
    assert res["exit_code"] == 3


def test_missing_required_file_is_a_validation_error(setup):
    client, data_dir = setup
    add_tool(data_dir, "upper", script_manifest(), {"upper.py": SCRIPT})
    run_id = client.post("/api/v1/my-tools/upper/runs").json()["run_id"]
    r = client.post(f"/api/v1/my-tools/runs/{run_id}/start", json={"values": {}})
    assert r.status_code == 422 and "Text file" in r.json()["error"]["message"]


def test_save_as_gives_the_program_the_name_it_expects(setup):
    client, data_dir = setup
    m = script_manifest()
    m["inputs"][0]["save_as"] = "Fixed Name&.txt"
    add_tool(data_dir, "upper", m, {"upper.py": SCRIPT})
    run_id = client.post("/api/v1/my-tools/upper/runs").json()["run_id"]
    r = client.put(
        f"/api/v1/my-tools/runs/{run_id}/inputs/src", params={"name": "anything.txt"}, content=b"x"
    )
    assert r.json()["file"] == "Fixed Name&.txt"


def test_script_timeout_kills_the_program(setup):
    client, data_dir = setup
    add_tool(
        data_dir,
        "sleepy",
        {
            "name": "Sleepy",
            "kind": "script",
            "command": [sys.executable, "-c", "import time; time.sleep(60)"],
            "timeout_seconds": 5,
        },
    )
    run_id = client.post("/api/v1/my-tools/sleepy/runs").json()["run_id"]
    started = time.monotonic()
    res = client.post(f"/api/v1/my-tools/runs/{run_id}/start", json={"values": {}}).json()
    assert res["timed_out"] is True and res["exit_code"] is None
    assert time.monotonic() - started < 20


def test_output_paths_cannot_leave_the_work_folder(setup, tmp_path):
    client, data_dir = setup
    add_tool(data_dir, "upper", script_manifest(), {"upper.py": SCRIPT})
    run_id = client.post("/api/v1/my-tools/upper/runs").json()["run_id"]
    secret = tmp_path / "secret.txt"
    secret.write_text("s")
    work = svc.runs_dir(data_dir) / run_id / "work"
    (work / "link.txt").symlink_to(secret)
    for path in ("../run.json", "/etc/passwd", "link.txt", str(secret)):
        assert client.get(f"/api/v1/my-tools/runs/{run_id}/file", params={"path": path}).status_code == 404
    assert client.get("/api/v1/my-tools/runs/..%2F..%2Fx/zip").status_code == 404
    assert client.post("/api/v1/my-tools/../runs").status_code in {404, 405}


def test_child_does_not_inherit_app_settings(monkeypatch):
    monkeypatch.setenv("QA_COMPANION_DATA_DIR", "/secret")
    monkeypatch.setenv("VIRTUAL_ENV", "/app/venv")
    env = svc._child_env()
    assert "QA_COMPANION_DATA_DIR" not in env and "VIRTUAL_ENV" not in env
    assert env["PYTHONIOENCODING"] == "utf-8"


def test_old_runs_are_cleaned_up(tmp_path):
    old = svc.runs_dir(tmp_path) / "old"
    new = svc.runs_dir(tmp_path) / "new"
    old.mkdir(parents=True)
    new.mkdir()
    import os

    week_ago = time.time() - 8 * 86400
    os.utime(old, (week_ago, week_ago))
    assert svc.clean_old_runs(tmp_path) == 1
    assert not old.exists() and new.exists()


# ---- Server tools ------------------------------------------------------------------------------


def test_server_tool_start_and_stop(setup):
    client, data_dir = setup
    port = free_port()
    add_tool(
        data_dir,
        "srv",
        {
            "name": "Srv",
            "kind": "server",
            "command": [sys.executable, "-m", "http.server", "--bind", "127.0.0.1", "{port}"],
            "port": port,
        },
        {"index.html": "<p>srv</p>"},
    )
    assert client.get("/api/v1/my-tools/srv/server").json()["running"] is False
    r = client.post("/api/v1/my-tools/srv/server/start")
    assert r.status_code == 200, r.text
    assert r.json() == {"running": True, "started_here": True, "url": f"http://127.0.0.1:{port}/"}
    assert svc.port_open(port)
    r = client.post("/api/v1/my-tools/srv/server/stop")
    assert r.json()["running"] is False
    deadline = time.monotonic() + 5
    while svc.port_open(port) and time.monotonic() < deadline:
        time.sleep(0.1)
    assert not svc.port_open(port)


def test_server_that_exits_reports_its_log(setup):
    client, data_dir = setup
    add_tool(
        data_dir,
        "bad",
        {
            "name": "Bad",
            "kind": "server",
            "command": [sys.executable, "-c", "print('boom: missing module'); raise SystemExit(2)"],
            "port": free_port(),
        },
    )
    r = client.post("/api/v1/my-tools/bad/server/start")
    assert r.status_code == 409
    msg = r.json()["error"]["message"]
    assert "exit code 2" in msg and "boom: missing module" in msg


def test_server_already_running_elsewhere_is_reused_not_stopped(setup):
    client, data_dir = setup
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        s.listen()
        port = s.getsockname()[1]
        add_tool(
            data_dir,
            "ext",
            {
                "name": "Ext",
                "kind": "server",
                "command": [sys.executable, "-c", "raise SystemExit(1)"],
                "port": port,
            },
        )
        r = client.post("/api/v1/my-tools/ext/server/start").json()
        assert r["running"] is True and r["started_here"] is False
        # Stop does not touch a server QA Companion did not start.
        assert client.post("/api/v1/my-tools/ext/server/stop").json()["running"] is True


def test_wrong_kind_is_refused(setup):
    client, data_dir = setup
    add_tool(data_dir, "page-a", {"name": "Page A", "kind": "page"}, {"index.html": "x"})
    assert client.post("/api/v1/my-tools/page-a/runs").json()["error"]["code"] == "wrong_kind"
    assert client.post("/api/v1/my-tools/page-a/server/start").json()["error"]["code"] == "wrong_kind"
    assert client.post("/api/v1/my-tools/nope/runs").status_code == 404


# ---- The page-tools listener -------------------------------------------------------------------


@pytest.fixture
def pages(tmp_path):
    add_tool(
        tmp_path, "page-a", {"name": "Page A", "kind": "page"}, {"index.html": "<p>page a</p>", "app.js": "1"}
    )
    add_tool(tmp_path, "upper", script_manifest(), {"upper.py": SCRIPT})
    (tmp_path / "outside.txt").write_text("outside")
    return TestClient(build_tools_app(tmp_path, 8766, 8765), base_url="http://127.0.0.1:8766")


def test_page_tool_is_served_with_its_own_policy(pages):
    r = pages.get("/page-a/index.html")
    assert r.status_code == 200 and "page a" in r.text
    csp = r.headers["content-security-policy"]
    assert "connect-src 'self'" in csp
    assert "frame-ancestors http://127.0.0.1:8765 http://localhost:8765" in csp
    assert pages.get("/page-a/").status_code == 200  # entry by default
    assert (
        pages.get("/page-a/app.js")
        .headers["content-type"]
        .startswith(("text/javascript", "application/javascript"))
    )


def test_page_listener_refuses_what_it_should(pages):
    assert pages.get("/page-a/qa-tool.json").status_code == 404
    assert pages.get("/page-a/../outside.txt").status_code == 404
    assert pages.get("/page-a/%2e%2e/outside.txt").status_code == 404
    assert pages.get("/upper/upper.py").status_code == 404  # only page tools are served
    assert pages.post("/page-a/index.html").status_code == 405
    assert pages.get("/page-a/index.html", headers={"host": "evil.example:8766"}).status_code == 403


def test_main_app_may_frame_local_tools(setup):
    client, _ = setup
    csp = client.get("/api/v1/health").headers["content-security-policy"]
    assert "frame-src http://127.0.0.1:* http://localhost:*" in csp
