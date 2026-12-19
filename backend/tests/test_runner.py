"""Code runner (Q-10: rootless Docker only). Docker is faked; the harness itself really runs."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.labs.automation import STARTER
from app.main import create_app
from app.services.runner import Runner, RunnerConfig
from tests.conftest import BASE_URL, make_config, ollama_transport

ROOTLESS = json.dumps(["name=seccomp,profile=builtin", "name=rootless", "name=cgroupns"])
ROOTFUL = json.dumps(["name=apparmor,profile=default", "name=seccomp,profile=builtin", "name=cgroupns"])

PERFECT = """
import unittest
from decimal import Decimal
from pricing import line_total

class T(unittest.TestCase):
    def test_total(self):
        self.assertEqual(line_total("2.50", 4), Decimal("10.00"))
    def test_qty_30_ok_31_rejected(self):
        self.assertEqual(line_total("1.00", 30), Decimal("30.00"))
        with self.assertRaises(ValueError):
            line_total("1.00", 31)
    def test_member_discount_at_10(self):
        self.assertEqual(line_total("10.00", 10, member=True), Decimal("90.00"))
    def test_half_up(self):
        self.assertEqual(line_total("0.125", 1), Decimal("0.13"))
    def test_zero_price_rejected(self):
        with self.assertRaises(ValueError):
            line_total("0", 1)
"""


class FakeDocker:
    """Fakes `docker info` and `image inspect`; runs the harness locally for `docker run`."""

    def __init__(self, options=ROOTLESS, info_rc=0, image_rc=0, run=None):
        self.options, self.info_rc, self.image_rc, self.run = options, info_rc, image_rc, run
        self.calls: list[list[str]] = []

    def __call__(self, cmd, **kw):
        self.calls.append(cmd)
        sub = cmd[1]
        if sub == "info":
            return subprocess.CompletedProcess(cmd, self.info_rc, self.options + "\n", "")
        if sub == "image":
            return subprocess.CompletedProcess(cmd, self.image_rc, "sha256:x", "")
        if sub == "kill":
            return subprocess.CompletedProcess(cmd, 0, "", "")
        if sub == "run":
            if self.run:
                return self.run(cmd, **kw)
            workdir = Path(cmd[cmd.index("--volume") + 1].split(":")[0])
            return subprocess.run(  # noqa: S603 - local harness in tests
                [sys.executable, "-B", str(workdir / "harness.py"), str(workdir / "test_user.py")],
                cwd=workdir,
                capture_output=True,
                text=True,
                timeout=kw.get("timeout"),
                check=False,
            )
        raise AssertionError(cmd)


def runner(tmp_path, fake, **cfg) -> Runner:
    return Runner(RunnerConfig(docker=sys.executable, **cfg), tmp_path / "runner", exec_fn=fake)


@pytest.fixture
def client_for(tmp_path):
    def make(fake, **cfg):
        app = create_app(
            make_config(tmp_path),
            ollama_transport=ollama_transport(down=True),
            runner=runner(tmp_path, fake, **cfg),
        )
        return TestClient(app, base_url=BASE_URL)

    return make


# ---- availability ----------------------------------------------------------------------


@pytest.mark.parametrize(
    "fake, state",
    [
        (FakeDocker(options=ROOTFUL), "not_rootless"),  # the owner's Docker on 2026-12-19
        (FakeDocker(info_rc=1), "daemon_unreachable"),
        (FakeDocker(image_rc=1), "image_missing"),
        (FakeDocker(), "available"),
    ],
)
def test_status_states(tmp_path, fake, state):
    s = runner(tmp_path, fake).status()
    assert s["state"] == state and s["available"] is (state == "available")


def test_docker_missing_and_turned_off(tmp_path):
    r = Runner(RunnerConfig(docker="/nonexistent/docker"), tmp_path, exec_fn=FakeDocker())
    assert r.status()["state"] == "docker_missing"
    assert runner(tmp_path, FakeDocker(), enabled=False).status()["state"] == "turned_off"


def test_refuses_to_run_on_root_docker(client_for):
    fake = FakeDocker(options=ROOTFUL)
    with client_for(fake) as c:
        r = c.post("/api/v1/labs/automation/run", json={"code": PERFECT})
        assert r.status_code == 409 and r.json()["error"]["code"] == "runner_unavailable"
        assert "rootless" in r.json()["error"]["message"]
    assert not any(cmd[1] == "run" for cmd in fake.calls)


def test_container_is_locked_down(tmp_path):
    cmd = runner(tmp_path, FakeDocker()).docker_command(Path("/w"), "n")
    joined = " ".join(cmd)
    for flag in (
        "--network none",
        "--read-only",
        "--cap-drop ALL",
        "--security-opt no-new-privileges",
        "--user 65534:65534",
        "--memory 256m",
        "--memory-swap 256m",
        "--pids-limit 64",
        "--cpus 1",
        "--rm",
    ):
        assert flag in joined, flag
    assert "/w:/work:ro" in joined
    assert "docker.sock" not in joined and "--privileged" not in joined


# ---- running ---------------------------------------------------------------------------


def test_perfect_tests_catch_all_defects(client_for):
    with client_for(FakeDocker()) as c:
        lab = c.get("/api/v1/labs/automation").json()
        assert lab["runner"]["available"] is True and "R1" in lab["spec"]
        out = c.post("/api/v1/labs/automation/run", json={"code": PERFECT}).json()
        assert out["outcome"] == "ok", out
        assert out["caught"] == 4 and out["tests_run"] == 5
        # Variant labels only: which defect is which stays hidden until the learner asks.
        assert all(set(v) == {"label", "caught"} for v in out["variants"])
        assert len(c.get("/api/v1/labs/automation/defects").json()["items"]) == 4


def test_starter_is_valid_but_catches_nothing(tmp_path):
    out = runner(tmp_path, FakeDocker()).run_tests(STARTER)
    assert out["outcome"] == "ok" and out["caught"] == 0


def test_wrong_test_is_reported_not_counted(tmp_path):
    wrong = PERFECT.replace('Decimal("0.13")', 'Decimal("0.12")')
    out = runner(tmp_path, FakeDocker()).run_tests(wrong)
    assert out["outcome"] == "invalid_tests" and out["caught"] == 0
    assert "test_half_up" in out["reference"]["detail"]


def test_syntax_error_and_no_tests(tmp_path):
    r = runner(tmp_path, FakeDocker())
    assert r.run_tests("def (:\n")["outcome"] == "load_error"
    out = r.run_tests("x = 1\n")
    assert out["outcome"] == "invalid_tests" and "No tests ran" in out["message"]


def test_output_from_learner_code_is_shown(tmp_path):
    code = STARTER.replace(
        "    def test_simple_total(self):",
        "    def test_simple_total(self):\n        print('hello from test')",
    )
    assert "hello from test" in runner(tmp_path, FakeDocker()).run_tests(code)["output"]


def test_timeout_kills_the_container(tmp_path):
    def hang(cmd, **kw):
        raise subprocess.TimeoutExpired(cmd, kw["timeout"])

    fake = FakeDocker(run=hang)
    out = runner(tmp_path, fake).run_tests(PERFECT)
    assert out["outcome"] == "timeout"
    name = next(c for c in fake.calls if c[1] == "run")[4]
    assert ["kill", name] == next(c for c in fake.calls if c[1] == "kill")[1:]


def test_out_of_memory_is_explained(tmp_path):
    fake = FakeDocker(run=lambda cmd, **kw: subprocess.CompletedProcess(cmd, 137, "", "Killed"))
    out = runner(tmp_path, fake).run_tests(PERFECT)
    assert out["outcome"] == "crashed" and "256 MB" in out["message"]


def test_work_folder_is_removed_and_size_limited(tmp_path, client_for):
    r = runner(tmp_path, FakeDocker())
    r.run_tests(STARTER)
    assert list((tmp_path / "runner").iterdir()) == []
    with pytest.raises(ValueError):
        r.run_tests("#" * 20_001)
    with client_for(FakeDocker()) as c:
        assert c.post("/api/v1/labs/automation/run", json={"code": "#" * 20_001}).status_code == 422


def test_old_endpoint_is_gone(client_for):
    with client_for(FakeDocker()) as c:
        assert c.post("/api/v1/labs/runner/run").status_code == 410


def test_missing_cgroup_delegation_is_explained(tmp_path):
    err = "Error response from daemon: NanoCPUs can not be set, as your kernel does not support CPU CFS."
    fake = FakeDocker(run=lambda cmd, **kw: subprocess.CompletedProcess(cmd, 125, "", err))
    out = runner(tmp_path, fake).run_tests(PERFECT)
    assert out["outcome"] == "crashed" and "Delegate=" in out["message"]
