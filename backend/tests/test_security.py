from fastapi.testclient import TestClient

from app.main import create_app
from tests.conftest import BASE_URL, ollama_transport


def test_openapi_is_served_locally(client):
    assert client.get("/api/v1/openapi.json").status_code == 200


def test_swagger_docs_disabled_because_they_load_cdn_scripts(client):
    # /docs and /redoc fall through to the app's own pages; no CDN-loading docs page exists.
    for path in ("/docs", "/redoc"):
        text = client.get(path).text.lower()
        assert "swagger" not in text and "redoc" not in text and "cdn" not in text


def test_foreign_host_header_is_rejected(client):
    r = client.get("/api/v1/openapi.json", headers={"host": "evil.example:8765"})
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "forbidden"


def test_localhost_host_header_is_accepted(client):
    r = client.get("/api/v1/openapi.json", headers={"host": "localhost:8765"})
    assert r.status_code == 200


def test_wrong_port_in_host_is_rejected(client):
    assert client.get("/api/v1/openapi.json", headers={"host": "127.0.0.1:9999"}).status_code == 403


def test_foreign_origin_is_rejected(client):
    r = client.get("/api/v1/openapi.json", headers={"origin": "https://evil.example"})
    assert r.status_code == 403


def test_null_origin_is_rejected(client):
    assert client.get("/api/v1/openapi.json", headers={"origin": "null"}).status_code == 403


def test_own_origin_is_accepted(client):
    r = client.get("/api/v1/openapi.json", headers={"origin": "http://127.0.0.1:8765"})
    assert r.status_code == 200


def test_security_headers_present_even_on_errors(client):
    for r in (
        client.get("/api/v1/openapi.json"),
        client.get("/nope"),
        client.get("/x", headers={"host": "evil:1"}),
    ):
        assert "default-src 'self'" in r.headers["content-security-policy"]
        assert r.headers["x-content-type-options"] == "nosniff"
        assert r.headers["referrer-policy"] == "no-referrer"


def test_no_cors_headers(client):
    r = client.options(
        "/api/v1/openapi.json",
        headers={"origin": "http://127.0.0.1:8765", "access-control-request-method": "GET"},
    )
    assert "access-control-allow-origin" not in r.headers


def test_error_format_for_unknown_route(client):
    body = client.get("/api/v1/does-not-exist").json()
    assert body["error"]["code"] == "not_found"


def test_logs_contain_no_body_or_query(config):
    marker = "SECRET-MARKER-12345"
    app = create_app(config, ollama_transport=ollama_transport(down=True))
    with TestClient(app, base_url=BASE_URL) as c:
        c.post(f"/api/v1/anything?token={marker}", content=f'{{"note": "{marker}"}}')
        c.get(f"/api/v1/openapi.json?q={marker}")
    log_text = (config.logs_dir / "app.log").read_text()
    assert "/api/v1/openapi.json" in log_text
    assert marker not in log_text


def test_fastapi_telemetry_is_off_even_if_environment_asks(config, monkeypatch):
    monkeypatch.setenv("FASTAPI_OTEL_AUTO_CONFIGURE", "true")
    monkeypatch.setenv("OTEL_EXPORTER_OTLP_ENDPOINT", "https://collector.example")
    app = create_app(config, ollama_transport=ollama_transport(down=True))
    assert app._telemetry["auto_configure"] is False
    assert not app._native_telemetry.enabled()
    with TestClient(app, base_url=BASE_URL) as c:
        assert c.get("/api/v1/openapi.json").status_code == 200
