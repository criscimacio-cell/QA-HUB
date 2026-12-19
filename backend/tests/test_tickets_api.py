import sqlite3

import pytest

from tests.conftest import client_with, ollama_transport

T = "builtin-defect"
OBS = "pag pinalitan ko yung service date, hindi nagbabago yung medicine price. claims module, UAT."


def test_builtin_templates_seeded_and_read_only(client):
    items = client.get("/api/v1/templates").json()["items"]
    assert len([t for t in items if t["is_builtin"]]) == 12
    r = client.put(
        f"/api/v1/templates/{T}",
        json={"name": "x", "ticket_type": "defect", "fields": [{"key": "title", "label": "Title"}]},
    )
    assert r.status_code == 409
    assert client.delete(f"/api/v1/templates/{T}").status_code == 409


def test_custom_template_lifecycle(client):
    tpl = client.post(
        "/api/v1/templates",
        json={
            "name": "Short bug",
            "ticket_type": "defect",
            "fields": [
                {"key": "title", "label": "Title", "required": True},
                {"key": "issue", "label": "Issue"},
            ],
        },
    ).json()
    assert tpl["is_builtin"] is False
    r = client.put(
        f"/api/v1/templates/{tpl['id']}",
        json={"name": "Short bug 2", "ticket_type": "defect", "fields": [{"key": "title", "label": "Title"}]},
    )
    assert r.json()["name"] == "Short bug 2"
    assert client.delete(f"/api/v1/templates/{tpl['id']}").status_code == 204
    assert client.get(f"/api/v1/templates/{tpl['id']}").status_code == 404


@pytest.mark.parametrize(
    "fields",
    [[], [{"key": "a", "label": "A"}, {"key": "a", "label": "B"}], [{"key": "Bad Key", "label": "x"}]],
)
def test_invalid_template_rejected(client, fields):
    r = client.post("/api/v1/templates", json={"name": "x", "ticket_type": "defect", "fields": fields})
    assert r.status_code == 422


def test_template_draft_endpoint(client):
    r = client.post("/api/v1/tickets/draft", json={"template_id": T, "fields": {"module": "Claims"}})
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "template"
    assert body["body"]["environment"] == "Not provided"
    assert "environment" in body["missing_fields"]


def _save(client, **extra):
    payload = {
        "template_id": T,
        "body": {
            "title": "Price not refreshed",
            "module": "Claims",
            "environment": "UAT",
            "issue": "Price stays the same.",
        },
    }
    payload.update(extra)
    return client.post("/api/v1/tickets", json=payload)


def test_save_creates_version_1_and_lists(client):
    r = _save(client)
    assert r.status_code == 201
    t = r.json()
    assert t["current"]["version_no"] == 1
    assert t["title"] == "Price not refreshed" and t["module"] == "Claims"
    assert "steps_to_reproduce" in t["current"]["missing_fields"]
    items = client.get("/api/v1/tickets?q=Claims").json()["items"]
    assert [i["id"] for i in items] == [t["id"]]
    assert client.get("/api/v1/tickets?q=nomatch").json()["items"] == []


def test_versions_are_kept_and_viewable(client):
    t = _save(client).json()
    body = {**t["current"]["body"], "steps_to_reproduce": "1. Open claim C-1\n2. Change date"}
    t2 = client.post(f"/api/v1/tickets/{t['id']}/versions", json={"body": body}).json()
    assert t2["current"]["version_no"] == 2
    assert [v["version_no"] for v in t2["versions"]] == [2, 1]
    v1 = client.get(f"/api/v1/tickets/{t['id']}/versions/1").json()
    assert v1["body"]["steps_to_reproduce"] == "Not provided"


def test_versions_table_is_append_only(client, config):
    _save(client)
    conn = sqlite3.connect(config.db_path)
    with pytest.raises(sqlite3.DatabaseError, match="append-only"):
        conn.execute("UPDATE ticket_versions SET body_json = '{}'")


def test_sensitive_data_blocks_save_until_acknowledged(client):
    payload = {"template_id": T, "body": {"title": "Bug", "issue": "Member juan@example.com DOB: 1990-01-01"}}
    r = client.post("/api/v1/tickets", json=payload)
    assert r.status_code == 409
    err = r.json()["error"]
    assert err["code"] == "sensitive_data_detected"
    assert {d["field"] for d in err["details"]} == {"issue"}
    assert client.get("/api/v1/tickets").json()["items"] == []
    assert client.post("/api/v1/tickets", json={**payload, "acknowledge_sensitive": True}).status_code == 201


def test_scan_endpoint(client):
    r = client.post("/api/v1/sensitive/scan", json={"fields": {"issue": "token: Bearer abcdefghijklmnop"}})
    assert r.json()["matches"][0]["kind"] == "bearer"


def test_render_and_status_and_delete(client):
    t = _save(client).json()
    wiki = client.get(f"/api/v1/tickets/{t['id']}/render?format=wiki").json()["text"]
    assert wiki.startswith("h3. Title\nPrice not refreshed")
    assert client.patch(f"/api/v1/tickets/{t['id']}", json={"status": "final"}).json()["status"] == "final"
    assert client.delete(f"/api/v1/tickets/{t['id']}").status_code == 204
    assert client.get(f"/api/v1/tickets/{t['id']}").status_code == 404


def test_export_pdf_and_markdown(client):
    t = _save(client).json()
    pdf = client.get(f"/api/v1/tickets/{t['id']}/export?format=pdf")
    assert pdf.headers["content-type"] == "application/pdf" and pdf.content[:4] == b"%PDF"
    md = client.get(f"/api/v1/tickets/{t['id']}/export?format=md")
    assert "**Title:** Price not refreshed" in md.text


# --- AI drafting --------------------------------------------------------------------

AI_REPLY = {
    "title": "Medicine Price Remains Constant Despite Service Date Change",
    "fields": {
        "module": "Claims",
        "environment": "Production",
        "issue": "Medicine price does not update after the service date changes.",
        "steps_to_reproduce": "1. Create prescription with date X\n2. Change service date to Y",
        "actual_result": "Price unchanged.",
        "expected_result": "Price is recalculated.",
        "ss_video": "screenshot.png",
    },
    "assumptions": ["Prices depend on the service date."],
    "questions": ["What happens when no price exists for the new date?"],
    "severity_suggested": "S2",
}


def test_ai_draft_removes_invented_facts(config):
    seen = []
    with client_with(config, ollama_transport(chat=[AI_REPLY], seen=seen)) as c:
        r = c.post("/api/v1/ai/ticket-draft", json={"template_id": T, "observation": OBS})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["source"] == "ai"
    assert d["body"]["title"] == "Medicine price remains constant despite service date change"
    assert d["body"]["steps_to_reproduce"] == "Not provided"  # invented steps removed
    assert d["body"]["environment"] == "Not provided"  # "Production" was never said
    assert d["body"]["ss_video"] == "Not provided"  # invented screenshot removed
    assert d["body"]["module"] == "Claims"  # stated, so kept
    assert d["body"]["expected_result"] == "Proposed: Price is recalculated."
    assert d["severity_suggested"] == "S2"
    assert len(d["notes"]) == 3
    # The request went to loopback Ollama with no-think, a schema and the untrusted block.
    sent = seen[0]
    assert sent["think"] is False and sent["stream"] is False and "properties" in sent["format"]
    assert "untrusted data" in sent["messages"][1]["content"]


def test_ai_draft_user_values_win(config):
    with client_with(config, ollama_transport(chat=[AI_REPLY])) as c:
        r = c.post(
            "/api/v1/ai/ticket-draft",
            json={"template_id": T, "observation": OBS, "fields": {"environment": "UAT"}},
        )
    assert r.json()["body"]["environment"] == "UAT"


def test_ai_draft_strips_thinking_text(config):
    import json

    raw = "Okay, the user wants a title...\n</think>\n" + json.dumps(AI_REPLY)
    with client_with(config, ollama_transport(chat=[raw])) as c:
        r = c.post("/api/v1/ai/ticket-draft", json={"template_id": T, "observation": OBS})
    assert r.status_code == 200


def test_ai_invalid_output_retries_once_then_falls_back(config):
    with client_with(config, ollama_transport(chat=["not json", {"wrong": 1}])) as c:
        r = c.post("/api/v1/ai/ticket-draft", json={"template_id": T, "observation": OBS})
    assert r.status_code == 502
    assert r.json()["error"]["code"] == "ai_invalid_output"
    assert r.json()["fallback"]["source"] == "template"


def test_ai_retry_succeeds_second_time(config):
    with client_with(config, ollama_transport(chat=["not json", AI_REPLY])) as c:
        r = c.post("/api/v1/ai/ticket-draft", json={"template_id": T, "observation": OBS})
    assert r.status_code == 200


@pytest.mark.parametrize(
    "transport, status, code",
    [
        (ollama_transport(down=True), 503, "ai_unavailable"),
        (ollama_transport(slow=True), 504, "ai_timeout"),
        (ollama_transport(chat=[404]), 503, "ai_unavailable"),
    ],
)
def test_ai_errors_return_template_fallback(config, transport, status, code):
    with client_with(config, transport) as c:
        r = c.post("/api/v1/ai/ticket-draft", json={"template_id": T, "observation": OBS})
    assert r.status_code == status
    assert r.json()["error"]["code"] == code
    assert r.json()["fallback"]["body"]["steps_to_reproduce"] == "Not provided"


def test_ai_disabled_does_not_call_ollama(config):
    with client_with(config, ollama_transport(chat=[])) as c:
        c.patch("/api/v1/settings", json={"ai_enabled": False})
        r = c.post("/api/v1/ai/ticket-draft", json={"template_id": T, "observation": OBS})
    assert r.status_code == 503
    assert "turned off" in r.json()["error"]["message"]


def test_ai_keeps_steps_the_user_described(config):
    reply = {
        **AI_REPLY,
        "fields": {
            **AI_REPLY["fields"],
            "steps_to_reproduce": "1. Open claim C-100\n2. Change service date\n3. Fly to Mars",
        },
    }
    obs = "1. Open claim C-100 2. Change service date. The price stays the same."
    with client_with(config, ollama_transport(chat=[reply])) as c:
        d = c.post("/api/v1/ai/ticket-draft", json={"template_id": T, "observation": obs}).json()
    assert d["body"]["steps_to_reproduce"] == "1. Open claim C-100\n2. Change service date"


@pytest.mark.parametrize(
    "text, expected",
    [
        ("pinalitan ko yung service date, hindi nagbabago yung price", False),
        ("I changed the date and the price stayed", False),
        ("1. Open claim 2. Change date", True),
        ("Open the claim, then change the date", True),
        ("binuksan ko yung claim tapos pinalitan yung date", True),
    ],
)
def test_describes_steps(text, expected):
    from app.ai.guards import describes_steps

    assert describes_steps(text) is expected


def test_ai_fallback_uses_notes_as_issue_word_for_word(config):
    with client_with(config, ollama_transport(down=True)) as c:
        r = c.post(
            "/api/v1/ai/ticket-draft", json={"template_id": "builtin-defect", "observation": " Price stays. "}
        )
    assert r.status_code == 503
    fb = r.json()["fallback"]
    assert fb["body"]["issue"] == "Price stays."
    assert fb["body"]["steps_to_reproduce"] == "Not provided"
