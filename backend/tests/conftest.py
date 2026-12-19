from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import create_app

PORT = 8765
BASE_URL = f"http://127.0.0.1:{PORT}"


def make_config(tmp_path: Path, **overrides) -> Config:
    return Config(data_dir=tmp_path / "data", port=PORT, frontend_dist=tmp_path / "no-dist", **overrides)


def ollama_transport(
    models: list[str] | None = None,
    *,
    down: bool = False,
    slow: bool = False,
    chat: list | None = None,
    seen: list | None = None,
):
    """A fake Ollama. `chat` is a list of replies for /api/chat: a dict/list is sent as the
    message content (JSON-encoded), a str is sent as raw content, an int is an HTTP status."""
    replies = list(chat or [])

    def handler(request: httpx.Request) -> httpx.Response:
        if down:
            raise httpx.ConnectError("connection refused", request=request)
        if slow:
            raise httpx.ReadTimeout("timed out", request=request)
        if request.url.path == "/api/chat":
            if seen is not None:
                seen.append(json.loads(request.content))
            reply = replies.pop(0) if replies else 500
            if isinstance(reply, int):
                return httpx.Response(reply, json={"error": "x"})
            content = reply if isinstance(reply, str) else json.dumps(reply)
            return httpx.Response(200, json={"message": {"role": "assistant", "content": content}})
        assert request.url.path == "/api/tags"
        return httpx.Response(200, json={"models": [{"name": m} for m in (models or [])]})

    return httpx.MockTransport(handler)


def client_with(config, transport):
    return TestClient(create_app(config, ollama_transport=transport), base_url=BASE_URL)


@pytest.fixture(autouse=True)
def _no_real_docker(monkeypatch):
    """Tests never touch the machine's Docker; test_runner.py injects a fake runner instead."""
    monkeypatch.setenv("QA_COMPANION_RUNNER", "off")


@pytest.fixture
def config(tmp_path: Path) -> Config:
    return make_config(tmp_path)


@pytest.fixture
def client(config: Config):
    app = create_app(config, ollama_transport=ollama_transport(down=True))
    with TestClient(app, base_url=BASE_URL) as c:
        yield c
