from app.services.sensitive import scan_text
from app.services.templates_builtin import BUILTIN
from app.services.ticket_engine import finalize, render, suggest_title, to_sentence_case

DEFECT = BUILTIN["defect"][1]


def test_medicine_price_example_matches_17_templates():
    body, missing = finalize(
        DEFECT,
        {
            "module": "Claims",
            "environment": "UAT",
            "issue": "Medicine price stays the same after the service date is changed.",
            "actual_result": "Medicine price remains unchanged after service date change.",
            "expected_result": "Medicine price is recalculated based on the new service date.",
        },
    )
    assert body["title"] == "[Claims] Medicine price stays the same after the service date is changed"
    assert body["steps_to_reproduce"] == "Not provided"
    assert body["ss_video"] == "Not provided"
    assert body["expected_result"].startswith("Proposed: ")
    assert missing == ["steps_to_reproduce"]


def test_confirmed_expected_result_is_not_marked_proposed():
    body, _ = finalize(DEFECT, {"expected_result": "Price uses the new date."}, {"expected_result"})
    assert body["expected_result"] == "Price uses the new date."


def test_all_required_missing_on_empty_input():
    _, missing = finalize(DEFECT, {})
    assert missing == [f["key"] for f in DEFECT if f["required"]]


def test_same_input_same_output():
    values = {"module": "Billing", "issue": "Total is wrong."}
    assert finalize(DEFECT, dict(values)) == finalize(DEFECT, dict(values))


def test_title_truncated_and_no_module():
    assert suggest_title("", "x" * 120).endswith("…")
    assert len(suggest_title("", "x" * 120)) == 80
    assert suggest_title("", "") == ""


def test_sentence_case_for_ai_titles():
    assert to_sentence_case("Medicine Price Remains Constant Despite Service Date Change") == (
        "Medicine price remains constant despite service date change"
    )
    assert to_sentence_case("[Claims] API Returns Wrong UAT Data") == "[Claims] API returns wrong UAT data"
    assert to_sentence_case("Login fails for locked users") == "Login fails for locked users"


def test_render_formats():
    body, _ = finalize(DEFECT, {"title": "T", "steps_to_reproduce": "1. Open claim\n2. Change date"})
    wiki = render(DEFECT, body, "wiki")
    assert "h3. Steps to Reproduce\n# Open claim\n# Change date" in wiki
    md = render(DEFECT, body, "markdown")
    assert "**Title:** T" in md and "**Steps to Reproduce:**\n1. Open claim" in md
    plain = render(DEFECT, body, "plain")
    assert "Title: T" in plain and "  1. Open claim" in plain


def test_concise_drops_optional_not_provided():
    body, _ = finalize(DEFECT, {"title": "T"})
    concise = render(DEFECT, body, "plain", "concise")
    assert "Acceptance Criteria" not in concise
    assert "Steps to Reproduce: Not provided" in concise


def test_sensitive_patterns():
    kinds = {
        m.kind
        for m in scan_text(
            "Contact juan@example.com or 0917 123 4567, DOB: 1990-01-01, ID 12-345678901-2, "
            "password=hunter22 Authorization: Bearer abcdefghijklmnop eyJhbGciOi.eyJzdWIiOi.SflKxwRJSM"
        )
    }
    assert kinds >= {"email", "ph_mobile", "birth_date", "health_id", "password", "bearer", "jwt"}


def test_sensitive_clean_text_has_no_matches():
    assert scan_text("Medicine price stays the same after the service date changes in UAT.") == []


def test_sensitive_excerpt_is_masked():
    (m,) = scan_text("juan.delacruz@example.com")
    assert "delacruz" not in m.excerpt
