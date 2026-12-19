import csv
import io

import pytest
from openpyxl import load_workbook
from pypdf import PdfReader

from app.services.exports import cases_csv
from app.services.requirements import analyze, generate_cases
from tests.conftest import client_with, ollama_transport

REQ = """The system shall allow a claim quantity between 1 and 30.
Search results should load fast.
The eligibility page must show coverage end date.
Background: this module is used by clinic staff."""


def test_analysis_finds_statements_ambiguity_and_gaps():
    a = analyze(REQ)
    assert [s.ref for s in a.statements] == ["R-1", "R-2", "R-3"]
    assert a.other_sentences == ["Background: this module is used by clinic staff."]
    assert a.statements[0].bounds == [("between", 1, 30)]
    assert a.statements[1].ambiguous == ["fast"]
    texts = " | ".join(g["text"] for g in a.gaps)
    assert "'fast' is not measurable" in texts
    assert "'should' — is this mandatory" in texts
    assert "inclusive" in texts
    assert "invalid input" in texts  # no error handling mentioned


def test_no_statements_gives_a_gap():
    a = analyze("Clinic staff use this page every day.")
    assert a.statements == []
    assert "No testable statement" in a.gaps[0]["text"]


def test_generated_cases_trace_and_flag_uncertainty():
    cases = generate_cases(analyze(REQ), module="Claims")
    assert all(c["requirement_ref"] in {"R-1", "R-2", "R-3"} for c in cases)
    assert [c["case_key"] for c in cases] == [f"TC-{i:03d}" for i in range(1, len(cases) + 1)]
    boundary = [c for c in cases if c["case_type"] == "boundary"]
    assert [c["test_data"] for c in boundary] == ["value = 0", "value = 1", "value = 30", "value = 31"]
    assert boundary[0]["expected_result"].startswith("Rejected")
    assert boundary[1]["expected_result"].startswith("Accepted")
    negatives = [c for c in cases if c["requirement_ref"] == "R-1" and c["scenario"].startswith("Not met")]
    assert negatives[0]["expected_result"].startswith("Not provided")
    assert negatives[0]["review_status"] == "needs_clarification"
    fast = [c for c in cases if c["requirement_ref"] == "R-2" and c["case_type"] == "positive"][0]
    assert "fast" in fast["clarification"]
    assert len({c["scenario"].lower() for c in cases}) == len(cases)  # no duplicates


@pytest.mark.parametrize(
    "text, values",
    [
        ("Password must be at least 8 characters.", ["value = 7", "value = 8"]),
        ("Upload must not exceed 20 MB.", ["value = 20", "value = 21"]),
        ("Age must be more than 17.", ["value = 17", "value = 18"]),
    ],
)
def test_other_bounds(text, values):
    cases = [c for c in generate_cases(analyze(text)) if c["case_type"] == "boundary"]
    assert [c["test_data"] for c in cases] == values


def test_access_requirement_negative_is_security_type():
    cases = generate_cases(analyze("Only admins must access the billing report."))
    assert any(c["case_type"] == "security" for c in cases)


def _suite(client):
    r = client.post(
        "/api/v1/test-suites", json={"name": "Claims qty", "requirement_text": REQ, "module": "Claims"}
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_analyze_endpoint(client):
    r = client.post("/api/v1/requirements/analyze", json={"text": REQ}).json()
    assert len(r["testable_statements"]) == 3 and r["ambiguous_terms"][0]["term"] == "fast"


def test_suite_lifecycle(client):
    s = _suite(client)
    assert s["cases"] and s["gaps"]
    assert all(c["source"] == "rules" for c in s["cases"])
    case = s["cases"][0]
    s2 = client.patch(
        f"/api/v1/test-suites/{s['id']}/cases/{case['id']}",
        json={"review_status": "reviewed", "steps": [{"action": "Open claim", "expected": "Form shown"}]},
    ).json()
    edited = next(c for c in s2["cases"] if c["id"] == case["id"])
    assert edited["review_status"] == "reviewed" and edited["steps"][0]["action"] == "Open claim"
    s3 = client.post(
        f"/api/v1/test-suites/{s['id']}/cases", json={"scenario": "Manual case", "expected_result": "Works"}
    ).json()
    assert s3["cases"][-1]["case_key"] == f"TC-{len(s['cases']) + 1:03d}"
    gap = s["gaps"][0]
    s4 = client.patch(
        f"/api/v1/test-suites/{s['id']}/gaps/{gap['id']}",
        json={"status": "answered", "answer": "Under 2 seconds"},
    ).json()
    assert next(g for g in s4["gaps"] if g["id"] == gap["id"])["answer"] == "Under 2 seconds"
    assert client.get("/api/v1/test-suites").json()["items"][0]["case_count"] == len(s3["cases"])
    assert client.delete(f"/api/v1/test-suites/{s['id']}/cases/{case['id']}").status_code == 204
    assert client.delete(f"/api/v1/test-suites/{s['id']}").status_code == 204
    assert client.get(f"/api/v1/test-suites/{s['id']}").status_code == 404


def test_patch_rejects_null_and_unknown(client):
    s = _suite(client)
    cid = s["cases"][0]["id"]
    assert (
        client.patch(f"/api/v1/test-suites/{s['id']}/cases/{cid}", json={"scenario": None}).status_code == 422
    )
    assert (
        client.patch(f"/api/v1/test-suites/{s['id']}/cases/{cid}", json={"result": "pass"}).status_code == 422
    )


def test_exports(client):
    s = _suite(client)
    sid = s["id"]
    r = client.get(f"/api/v1/test-suites/{sid}/export?format=csv")
    rows = list(csv.reader(io.StringIO(r.content.decode("utf-8-sig"))))
    assert rows[0][0] == "ID" and len(rows) == len(s["cases"]) + 1
    assert "Pass" not in rows[0] and "Actual result" not in rows[0]
    wb = load_workbook(io.BytesIO(client.get(f"/api/v1/test-suites/{sid}/export?format=xlsx").content))
    assert wb.sheetnames == ["Test cases", "Open questions", "About"]
    assert wb["Test cases"].max_row == len(s["cases"]) + 1
    pdf = client.get(f"/api/v1/test-suites/{sid}/export?format=pdf").content
    assert pdf[:4] == b"%PDF"
    assert "Claims qty" in PdfReader(io.BytesIO(pdf)).pages[0].extract_text()


def test_csv_formula_injection_is_neutralised():
    data = cases_csv([{"case_key": "TC-1", "scenario": '=HYPERLINK("http://x")', "expected_result": "+1"}])
    rows = list(csv.reader(io.StringIO(data.decode("utf-8-sig"))))
    assert rows[1][3].startswith("'=") and rows[1][9] == "'+1"


def test_pdf_keeps_non_ascii(client):
    t = client.post(
        "/api/v1/tickets",
        json={
            "template_id": "builtin-defect",
            "body": {"title": "Niño claim fails", "issue": "Señor's claim is rejected."},
        },
    ).json()
    pdf = client.get(f"/api/v1/tickets/{t['id']}/export?format=pdf").content
    assert "Niño" in PdfReader(io.BytesIO(pdf)).pages[0].extract_text()


AI_CASES = {
    "cases": [
        {
            "requirement_ref": "R-1",
            "scenario": "Quantity 15 accepted",
            "case_type": "positive",
            "priority": "P1",
            "preconditions": "",
            "test_data": "15",
            "steps": [{"action": "Enter quantity 15", "expected": "Accepted"}],
            "expected_result": "Accepted",
            "clarification": None,
        },
        {
            "requirement_ref": "R-9",
            "scenario": "Invented requirement",
            "case_type": "positive",
            "priority": "P2",
            "preconditions": "",
            "test_data": "",
            "steps": [],
            "expected_result": "x",
            "clarification": None,
        },
        {
            "requirement_ref": "R-3",
            "scenario": "Missing end date",
            "case_type": "negative",
            "priority": "P2",
            "preconditions": "",
            "test_data": "",
            "steps": [],
            "expected_result": "",
            "clarification": None,
        },
    ]
}


def test_ai_cases_only_add_traceable_ones(config):
    with client_with(config, ollama_transport(chat=[AI_CASES])) as c:
        s = c.post(
            "/api/v1/test-suites", json={"name": "x", "requirement_text": REQ, "generate": "none"}
        ).json()
        r = c.post(f"/api/v1/test-suites/{s['id']}/ai-cases").json()
    assert r["ai"] == {"added": 2, "skipped": 1, "model": "qwen3:4b-instruct-2507-q4_K_M"}
    missing = next(x for x in r["cases"] if x["scenario"] == "Missing end date")
    assert missing["expected_result"] == "Not provided" and missing["review_status"] == "needs_clarification"
    assert all(x["source"] == "ai" for x in r["cases"])


def test_ai_cases_error_is_clear(config):
    with client_with(config, ollama_transport(down=True)) as c:
        s = c.post("/api/v1/test-suites", json={"name": "x", "requirement_text": REQ}).json()
        r = c.post(f"/api/v1/test-suites/{s['id']}/ai-cases")
    assert r.status_code == 503 and r.json()["error"]["code"] == "ai_unavailable"
