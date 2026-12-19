import json

import pytest

from app.labs import LABS


def _start(client, key, mode="guided", seed=1):
    r = client.post(f"/api/v1/labs/{key}/sessions", json={"mode": mode, "seed": seed})
    assert r.status_code == 201, r.text
    return r.json()


def _act(client, sid, action, **params):
    return client.post(f"/api/v1/labs/sessions/{sid}/act", json={"action": action, "params": params}).json()


def test_list_labs_and_runner_disabled(client):
    data = client.get("/api/v1/labs").json()
    assert {x["key"] for x in data["items"]} == {"login", "eligibility-api", "claims"}
    assert data["runner"]["available"] is False and "Q-10" in data["runner"]["reason"]
    r = client.post("/api/v1/labs/runner/run")
    assert r.status_code == 409 and r.json()["error"]["code"] == "runner_disabled"


def test_every_lab_has_contract_tasks_and_defects():
    for lab in LABS.values():
        assert lab.contract and lab.tasks and lab.defects
        assert all(t.hint for t in lab.tasks)
        refs = {c.split(":")[0] for c in lab.contract}
        assert all(d.contract_ref in refs for d in lab.defects)


def test_guided_mode_shows_hints_but_not_answers(client):
    s = _start(client, "login")
    assert s["tasks"] and s["tasks"][0]["hint"]
    assert "defects" not in s
    assert _start(client, "login", mode="independent")["tasks"] == []


def test_login_lab_defects(client):
    sid = _start(client, "login")["id"]
    assert _act(client, sid, "login", username="nobody", password="x")["result"]["message"] == (
        "No account with this username."
    )
    assert _act(client, sid, "login", username="clerk.ana", password=" Clinic#2026 ")["result"]["ok"] is True
    assert (
        _act(client, sid, "login", username="clerk.ana", password="Clinic#2026", remember_me=True)["result"][
            "session_hours"
        ]
        == 720
    )
    for _ in range(6):
        last = _act(client, sid, "login", username="clerk.ana", password="wrong")["result"]
    assert last["failed_attempts"] == 6 and "locked" not in last["message"]
    # Decoy: case-insensitive usernames are correct per C4.
    assert _act(client, sid, "login", username="CLERK.ANA", password="Clinic#2026")["result"]["ok"] is True


def _req(client, sid, path, token="demo-token-clinic-a", method="GET", **query):
    return _act(client, sid, "request", method=method, path=path, query=query, token=token)["result"]


def test_api_lab_defects_and_correct_behaviour(client):
    sid = _start(client, "eligibility-api")["id"]
    ok = _req(client, sid, "/members/M-0001/eligibility", date="2026-01-15")
    assert ok["status"] == 200 and ok["body"]["eligible"] is True
    assert _req(client, sid, "/members/M-0002/eligibility", date="2026-01-14")["body"]["eligible"] is True
    assert (
        _req(client, sid, "/members/M-0002/eligibility", date="2026-01-15")["body"]["eligible"] is True
    )  # A1
    assert _req(client, sid, "/members/M-0002/eligibility", date="2026-01-16")["body"]["eligible"] is False
    crash = _req(client, sid, "/members/M-9999/eligibility", date="2026-01-15")  # A2
    assert crash["status"] == 500 and "NullReferenceException" in crash["body"]["error"]
    assert _req(client, sid, "/members/M-0001/eligibility")["status"] == 200  # A3
    assert _req(client, sid, "/members/M-0003/eligibility", date="2026-01-15")["status"] == 200  # A4
    # Correct behaviour (not defects):
    assert _req(client, sid, "/members/M-0001/eligibility", token="", date="2026-01-15")["status"] == 401
    assert _req(client, sid, "/members/M-0001/eligibility", method="POST", date="2026-01-15")["status"] == 405
    assert _req(client, sid, "/members/M-0001/eligibility", date="15/01/2026")["status"] == 400
    assert _req(client, sid, "/members/M-0001/eligibility", date="2026-02-30")["status"] == 400


def test_api_lab_never_uses_the_network(client, monkeypatch):
    import socket

    def boom(*a, **k):
        raise AssertionError("lab tried to open a network connection")

    monkeypatch.setattr(socket, "create_connection", boom)
    sid = _start(client, "eligibility-api")["id"]
    assert _req(client, sid, "http://example.com/members/M-0001/eligibility")["status"] == 404


def test_claims_lab_defects(client):
    sid = _start(client, "claims")["id"]
    view = client.get(f"/api/v1/labs/sessions/{sid}").json()["view"]
    assert view["member"]["member_type"] == "SENIOR" and view["co_pay_rate"] == "20%"  # C3
    s = _act(client, sid, "set_service_date", service_date="2026-02-10")["session"]["view"]
    assert [ln["unit_price"] for ln in s["lines"]] == ["2.50", "8.00"]  # C1: not refreshed
    s = _act(client, sid, "set_quantity", line=0, qty=12)["session"]["view"]
    assert s["lines"][0]["unit_price"] == "2.75" and s["lines"][1]["unit_price"] == "8.00"
    assert "between 1 and 30" in _act(client, sid, "set_quantity", line=0, qty=30)["result"]["error"]  # C2
    assert _act(client, sid, "set_quantity", line=0, qty=29)["result"] == {"message": "Quantity changed."}
    assert "error" in _act(client, sid, "set_quantity", line=0, qty=0)["result"]
    s = _act(client, sid, "set_member_type", member_type="Senior")["session"]["view"]
    assert s["co_pay_rate"] == "10%"
    # C4 totals are right (decoy).
    total = sum(float(x["line_total"]) for x in s["lines"])
    assert float(s["claim_total"]) == pytest.approx(total)
    assert float(s["member_share"]) == pytest.approx(round(total * 0.10, 2))


def test_reset_is_deterministic(client):
    s = _start(client, "claims", seed=7)
    sid = s["id"]
    _act(client, sid, "remove_line", line=0)
    _act(client, sid, "set_service_date", service_date="2026-03-01")
    again = client.post(f"/api/v1/labs/sessions/{sid}/reset").json()
    assert again["view"] == s["view"]
    assert _start(client, "claims", seed=7)["view"] == s["view"]


def test_findings_reveal_and_score(client):
    sid = _start(client, "claims")["id"]
    r = client.post(
        f"/api/v1/labs/sessions/{sid}/findings", json={"text": "Price stays old after date change"}
    )
    fid = r.json()["findings"][0]["id"]
    assert (
        client.post(f"/api/v1/labs/sessions/{sid}/findings", json={"text": "call 09171234567"}).status_code
        == 422
    )
    # Completion is recorded only after the answers were shown and checked (AC21).
    assert client.post(f"/api/v1/labs/sessions/{sid}/score", json={"found": ["C1"]}).status_code == 409
    revealed = client.post(f"/api/v1/labs/sessions/{sid}/reveal").json()
    assert {d["id"] for d in revealed["defects"]} == {"C1", "C2", "C3"}
    assert all(d["explanation"] for d in revealed["defects"])
    assert client.post(f"/api/v1/labs/sessions/{sid}/score", json={"found": ["X9"]}).status_code == 422
    done = client.post(f"/api/v1/labs/sessions/{sid}/score", json={"found": ["C1", "C1"]}).json()
    assert done["score_pct"] == 33 and done["finished_at"] and done["found_defects"] == ["C1"]
    assert client.delete(f"/api/v1/labs/sessions/{sid}/findings/{fid}").json()["findings"] == []
    lab = client.get("/api/v1/labs/claims").json()
    assert lab["best_score_pct"] == 33 and lab["sessions"][0]["id"] == sid


def test_bad_actions_are_messages_not_errors(client):
    sid = _start(client, "claims")["id"]
    assert "Unknown action" in _act(client, sid, "drop_table")["result"]["error"]
    assert "Line must be a number" in _act(client, sid, "remove_line", line="x")["result"]["error"]
    sid2 = _start(client, "eligibility-api")["id"]
    r = client.post(
        f"/api/v1/labs/sessions/{sid2}/act", json={"action": "request", "params": {"query": "notadict"}}
    ).json()
    assert "query must be" in r["result"]["error"]
    assert client.get("/api/v1/labs/nope").status_code == 404
    assert client.post("/api/v1/labs/login/sessions", json={"seed": 0}).status_code == 422


def test_lab_state_is_json_only(client, config):
    sid = _start(client, "claims")["id"]
    import sqlite3

    conn = sqlite3.connect(config.db_path)
    state = json.loads(conn.execute("SELECT state_json FROM lab_sessions WHERE id = ?", (sid,)).fetchone()[0])
    conn.close()
    assert state["claim_id"] == "CLM-0007"
