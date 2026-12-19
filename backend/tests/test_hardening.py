"""Defects found by the edge-case sweep of every endpoint (2026-12-19), kept as regressions."""

from __future__ import annotations

import io
import json
import logging
import zipfile

import pytest

from app.ai.adapter import NUM_CTX, OUTPUT_RESERVE_TOKENS, input_budget_chars, strip_thinking
from app.api.files import excerpt
from tests.conftest import client_with, ollama_transport

ZIP = {"content-type": "application/zip"}


def _note(client, title, body):
    r = client.post("/api/v1/knowledge", json={"title": title, "body": body})
    assert r.status_code == 201, r.text
    return r.json()


# ---- AI input budget ---------------------------------------------------------------


def test_too_long_input_is_refused_before_ollama_is_called(config):
    """Ollama silently drops the start of an over-long prompt: the system prompt with the
    'do not invent facts' rules. The adapter refuses instead, and the template fallback stays."""
    seen: list = []
    with client_with(config, ollama_transport(chat=[{"title": "x"}], seen=seen)) as c:
        r = c.post(
            "/api/v1/ai/ticket-draft",
            json={"template_id": "builtin-defect", "observation": "price wrong. " * 1500},
        )
    assert r.status_code == 413
    assert r.json()["error"]["code"] == "ai_input_too_large"
    assert "Shorten it" in r.json()["error"]["message"]
    assert r.json()["fallback"]["body"]  # the template draft is still offered
    assert seen == []  # nothing was sent to the model


def test_requirement_too_long_for_ai_cases(config):
    seen: list = []
    text = " ".join(f"The system shall check rule number {i} for every claim line." for i in range(400))
    with client_with(config, ollama_transport(chat=[{"cases": []}], seen=seen)) as c:
        suite = c.post("/api/v1/test-suites", json={"name": "Big", "requirement_text": text}).json()
        r = c.post(f"/api/v1/test-suites/{suite['id']}/ai-cases", json={})
    assert r.status_code == 413 and seen == []


def test_knowledge_ask_fits_many_long_documents_into_the_budget(config):
    seen: list = []
    reply = {"answer": "It follows the service date.", "citations": ["K1"], "unsure": False}
    with client_with(config, ollama_transport(chat=[reply], seen=seen)) as c:
        for i in range(5):
            body = "Background text. " * 2000 + "Medicine price follows the service date."
            _note(c, f"Pricing manual {i}", body)
        r = c.post("/api/v1/knowledge/ask", json={"question": "medicine price service date"})
    assert r.status_code == 200, r.text
    sent = seen[0]["messages"][1]["content"]
    assert len(sent) <= input_budget_chars()
    assert sent.count("Medicine price follows the service date.") == 5  # the matching passage, not the start


def test_excerpt_centres_on_the_first_match():
    text = "a" * 10_000 + " refund rule applies " + "b" * 10_000
    out = excerpt(text, ["refund"], 1000)
    assert "refund rule applies" in out and len(out) <= 1002 and out.startswith("… ")
    assert excerpt("short", ["x"], 1000) == "short"
    assert excerpt("z" * 5000, ["nomatch"], 100) == "z" * 100


def test_budget_leaves_room_for_the_answer():
    assert input_budget_chars() > 8000
    assert input_budget_chars() / 3 < NUM_CTX - OUTPUT_RESERVE_TOKENS


@pytest.mark.parametrize(
    "raw",
    ['```json\n{"a": 1}\n```', '```\n{"a": 1}\n```', '<think>x</think>\n```json\n{"a": 1}\n```', '{"a": 1}'],
)
def test_fenced_json_is_unwrapped(raw):
    assert json.loads(strip_thinking(raw)) == {"a": 1}


def test_fenced_ai_reply_is_accepted(config):
    reply = '```json\n{"answer": "Yes.", "citations": ["K1"], "unsure": false}\n```'
    with client_with(config, ollama_transport(chat=[reply])) as c:
        _note(c, "Pricing", "Medicine price is looked up by service date.")
        r = c.post("/api/v1/knowledge/ask", json={"question": "price"})
    assert r.status_code == 200 and r.json()["answer"] == "Yes."


# ---- SQL playground ----------------------------------------------------------------


def test_sql_with_nul_character_is_a_clear_error_not_a_crash(client):
    r = client.post("/api/v1/tools/sql", json={"sql": "SELECT 1;\x00"})
    assert r.status_code == 422
    assert "NUL" in r.json()["error"]["message"]


# ---- backup upload -----------------------------------------------------------------


def _zip(members: dict[str, bytes | str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for name, data in members.items():
            zf.writestr(name, data)
    return buf.getvalue()


@pytest.mark.parametrize(
    "members",
    [
        {},
        {"notes.txt": "hello"},
        {"../../evil.txt": "x", "manifest.json": "{}"},
        {"manifest.json": json.dumps({"app": "qa-companion"}), "qa_companion.db": b"not sqlite"},
    ],
)
def test_upload_of_an_unusable_zip_is_refused_and_not_kept(client, config, members):
    before = sorted(p.name for p in config.backups_dir.glob("*.zip"))
    r = client.post("/api/v1/backups/upload", content=_zip(members), headers=ZIP)
    assert r.status_code == 422, r.text
    assert r.json()["error"]["code"] == "invalid_backup"
    assert r.json()["error"]["details"]  # says which checks failed
    assert sorted(p.name for p in config.backups_dir.glob("*.zip")) == before


# ---- logging -----------------------------------------------------------------------


def test_unhandled_error_is_logged_as_500_not_0(client, caplog, monkeypatch):
    import app.api.tools as tools

    def boom(_sql):
        raise RuntimeError("boom")

    monkeypatch.setattr(tools, "run_sql", boom)
    with caplog.at_level(logging.INFO, logger="qa_companion.access"):
        try:
            client.post("/api/v1/tools/sql", json={"sql": "SELECT 1"})
        except RuntimeError:
            pass
    lines = [r.getMessage() for r in caplog.records if r.name == "qa_companion.access"]
    assert any(line.startswith("POST /api/v1/tools/sql 500 ") for line in lines), lines


# ---- search excerpts ---------------------------------------------------------------


def test_snippet_marks_matches_with_control_characters_not_brackets(client):
    _note(client, "Brackets", "Codes like [E-404] appear when the medicine price lookup fails.")
    hit = client.get("/api/v1/search", params={"q": "medicine"}).json()["results"]
    detail = next(r["detail"] for r in hit if r["kind"] == "knowledge")
    assert "\x02medicine\x03" in detail.lower()
    assert "[E-404]" in detail  # a real bracket in the document is left alone


def test_rule_cases_do_not_repeat_the_requirement_id_in_the_scenario(client):
    text = "The system shall show the price."
    suite = client.post("/api/v1/test-suites", json={"name": "P", "requirement_text": text}).json()
    scenarios = [c["scenario"] for c in suite["cases"]]
    assert scenarios and all(not s.startswith("R-") for s in scenarios)


# ---- quiz --------------------------------------------------------------------------


def test_quiz_with_no_answers_is_refused_and_not_counted(client):
    key = "foundations.sdlc-stlc"
    quiz = client.get(f"/api/v1/academy/lessons/{key}/quiz").json()
    # What the page sends untouched: only the pre-filled order questions.
    untouched = {q["id"]: [c["id"] for c in q["choices"]] for q in quiz["questions"] if q["type"] == "order"}
    for answers in ({}, untouched):
        r = client.post(f"/api/v1/academy/lessons/{key}/attempts", json={"answers": answers})
        assert r.status_code == 422 and r.json()["error"]["code"] == "no_answers"
    lessons = [x for t in client.get("/api/v1/progress").json()["tracks"] for x in t["lessons"]]
    assert next(x for x in lessons if x["key"] == key)["attempts"] == 0
