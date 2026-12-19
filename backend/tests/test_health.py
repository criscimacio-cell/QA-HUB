import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from tests.conftest import BASE_URL, ollama_transport

MODEL = "qwen3:4b-instruct-2507-q4_K_M"


def health_with(config, transport, **settings):
    app = create_app(config, ollama_transport=transport)
    with TestClient(app, base_url=BASE_URL) as c:
        if settings:
            c.patch("/api/v1/settings", json=settings)
        return c.get("/api/v1/health")


@pytest.mark.parametrize(
    "transport, expected",
    [
        (ollama_transport([MODEL, "llama3.2:3b"]), "available"),
        (ollama_transport(["llama3.2:3b"]), "model_missing"),
        (ollama_transport([]), "model_missing"),
        (ollama_transport(down=True), "unavailable"),
        (ollama_transport(slow=True), "unavailable"),
    ],
)
def test_ai_states_and_health_still_200(config, transport, expected):
    r = health_with(config, transport)
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["db"]["status"] == "ok" and body["db"]["schema_version"] >= 1
    assert body["ai"]["status"] == expected
    assert body["ai"]["model"] == MODEL
    assert body["ai"]["message"]


def test_disabled_ai_is_not_probed(config):
    def handler(request):
        raise AssertionError("Ollama must not be called when AI is disabled")

    r = health_with(config, httpx.MockTransport(handler), ai_enabled=False)
    assert r.json()["ai"]["status"] == "disabled"


def test_ollama_error_status_counts_as_unavailable(config):
    r = health_with(config, httpx.MockTransport(lambda req: httpx.Response(500)))
    assert r.json()["ai"]["status"] == "unavailable"


def test_ollama_garbage_response_counts_as_unavailable(config):
    r = health_with(config, httpx.MockTransport(lambda req: httpx.Response(200, text="<html>")))
    assert r.json()["ai"]["status"] == "unavailable"


def test_untagged_model_name_matches_latest(config):
    r = health_with(config, ollama_transport(["llama3.2:latest"]), ai_model="llama3.2")
    assert r.json()["ai"]["status"] == "available"


def test_probe_only_calls_configured_loopback_url(config):
    seen = []

    def handler(request):
        seen.append(str(request.url))
        return httpx.Response(200, json={"models": []})

    health_with(config, httpx.MockTransport(handler))
    assert seen == ["http://127.0.0.1:11434/api/tags"]


def test_database_failure_returns_503(config):
    app = create_app(config, ollama_transport=ollama_transport(down=True))
    with TestClient(app, base_url=BASE_URL) as c:
        config.db_path.unlink()
        config.db_path.mkdir()  # a folder where the database file should be
        r = c.get("/api/v1/health")
    assert r.status_code == 503
    assert r.json()["db"]["status"] == "error"
