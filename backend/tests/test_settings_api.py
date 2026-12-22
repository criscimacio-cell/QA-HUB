import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from tests.conftest import BASE_URL, ollama_transport


def test_defaults(client):
    body = client.get("/api/v1/settings").json()
    assert body["theme"] == "system"
    assert body["ai_enabled"] is True
    assert body["ai_model"] == "qwen3:4b-instruct-2507-q4_K_M"
    assert body["ai_timeout_s"] == 60
    assert body["schema_version"] >= 1


def test_patch_updates_only_given_fields(client):
    r = client.patch("/api/v1/settings", json={"theme": "dark"})
    assert r.status_code == 200
    assert r.json()["theme"] == "dark"
    assert r.json()["ai_timeout_s"] == 60


def test_settings_persist_across_restart(config):
    """AC02: a new app instance on the same data folder sees the saved settings."""
    app1 = create_app(config, ollama_transport=ollama_transport(down=True))
    with TestClient(app1, base_url=BASE_URL) as c:
        c.patch(
            "/api/v1/settings",
            json={
                "theme": "light",
                "ai_enabled": False,
                "ai_model": "llama3.2:3b",
                "ai_timeout_s": 120,
            },
        )
    app2 = create_app(config, ollama_transport=ollama_transport(down=True))
    with TestClient(app2, base_url=BASE_URL) as c:
        body = c.get("/api/v1/settings").json()
    assert (body["theme"], body["ai_enabled"], body["ai_model"], body["ai_timeout_s"]) == (
        "light",
        False,
        "llama3.2:3b",
        120,
    )


@pytest.mark.parametrize(
    "payload, field",
    [
        ({"theme": "purple"}, "theme"),
        ({"ai_timeout_s": 0}, "ai_timeout_s"),
        ({"ai_timeout_s": 4}, "ai_timeout_s"),
        ({"ai_timeout_s": 301}, "ai_timeout_s"),
        ({"ai_timeout_s": 999}, "ai_timeout_s"),
        ({"ai_timeout_s": "60"}, "ai_timeout_s"),
        ({"ai_enabled": "yes"}, "ai_enabled"),
        ({"ai_model": ""}, "ai_model"),
        ({"ai_model": "model; rm -rf /"}, "ai_model"),
        ({"ai_model": "a" * 201}, "ai_model"),
        ({"unknown_key": 1}, "unknown_key"),
        ({"schema_version": 99}, "schema_version"),
        ({"theme": None}, "theme"),
    ],
)
def test_invalid_patch_is_rejected_with_error_format(client, payload, field):
    r = client.patch("/api/v1/settings", json=payload)
    assert r.status_code == 422
    err = r.json()["error"]
    assert err["code"] == "validation_error"
    assert any(d["field"] == field for d in err["details"]), err
    assert client.get("/api/v1/settings").json()["theme"] == "system"


def test_boundary_timeouts_are_accepted(client):
    assert client.patch("/api/v1/settings", json={"ai_timeout_s": 5}).status_code == 200
    assert client.patch("/api/v1/settings", json={"ai_timeout_s": 300}).status_code == 200


def test_empty_patch_is_rejected(client):
    r = client.patch("/api/v1/settings", json={})
    assert r.status_code == 422


def test_malformed_json_is_rejected(client):
    r = client.patch("/api/v1/settings", content="{not json", headers={"content-type": "application/json"})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "validation_error"


def test_accent_defaults_to_plum_and_can_be_changed(client):
    assert client.get("/api/v1/settings").json()["accent"] == "plum"
    for accent in ("indigo", "petrol", "graphite", "green", "plum"):
        r = client.patch("/api/v1/settings", json={"accent": accent})
        assert r.status_code == 200 and r.json()["accent"] == accent
    r = client.patch("/api/v1/settings", json={"accent": "terracotta"})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "validation_error"
    assert client.get("/api/v1/settings").json()["accent"] == "plum"
