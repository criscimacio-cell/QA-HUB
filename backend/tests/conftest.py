from __future__ import annotations

from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Config
from app.main import create_app

PORT = 8765
BASE_URL = f"http://127.0.0.1:{PORT}"


def make_config(tmp_path: Path, **overrides) -> Config:
    return Config(
        data_dir=tmp_path / "data", port=PORT, frontend_dist=tmp_path / "no-dist", **overrides
    )


def ollama_transport(models: list[str] | None = None, *, down: bool = False, slow: bool = False):
    """A fake Ollama. models=None with down=False means Ollama is up with no models."""

    def handler(request: httpx.Request) -> httpx.Response:
        if down:
            raise httpx.ConnectError("connection refused", request=request)
        if slow:
            raise httpx.ReadTimeout("timed out", request=request)
        assert request.url.path == "/api/tags"
        return httpx.Response(200, json={"models": [{"name": m} for m in (models or [])]})

    return httpx.MockTransport(handler)


@pytest.fixture
def config(tmp_path: Path) -> Config:
    return make_config(tmp_path)


@pytest.fixture
def client(config: Config):
    app = create_app(config, ollama_transport=ollama_transport(down=True))
    with TestClient(app, base_url=BASE_URL) as c:
        yield c
