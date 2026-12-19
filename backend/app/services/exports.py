"""CSV, XLSX and PDF exports (FR-009, AC05, AC18)."""

from __future__ import annotations

import csv
import io
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

CASE_COLUMNS = [
    ("case_key", "ID"),
    ("requirement_ref", "Requirement"),
    ("module", "Module"),
    ("scenario", "Scenario"),
    ("case_type", "Type"),
    ("priority", "Priority"),
    ("preconditions", "Preconditions"),
    ("test_data", "Test data"),
    ("steps", "Steps"),
    ("expected_result", "Expected result"),
    ("clarification", "Clarification"),
    ("review_status", "Review status"),
]
_FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def _cell(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, list):
        return "\n".join(
            f"{i}. {s.get('action', '')}" + (f" → {s['expected']}" if s.get("expected") else "")
            for i, s in enumerate(value, 1)
        )
    return str(value)


def _safe(text: str) -> str:
    """Stop spreadsheet apps from running text as a formula (CSV/formula injection)."""
    return "'" + text if text.startswith(_FORMULA_START) else text


def cases_csv(cases: list[dict]) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([label for _, label in CASE_COLUMNS])
    for c in cases:
        w.writerow([_safe(_cell(c.get(k))) for k, _ in CASE_COLUMNS])
    return ("\ufeff" + buf.getvalue()).encode("utf-8")  # BOM: Excel opens UTF-8 correctly


def cases_xlsx(suite_name: str, cases: list[dict], gaps: list[dict]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Test cases"
    ws.append([label for _, label in CASE_COLUMNS])
    for cell in ws[1]:
        cell.font = Font(bold=True)
    for c in cases:
        ws.append([_safe(_cell(c.get(k))) for k, _ in CASE_COLUMNS])
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(wrap_text=True, vertical="top")
    for col, width in zip("ABCDEFGHIJKL", (9, 12, 14, 50, 13, 9, 25, 20, 40, 40, 40, 18), strict=True):
        ws.column_dimensions[col].width = width
    ws.freeze_panes = "A2"
    gs = wb.create_sheet("Open questions")
    gs.append(["Requirement", "Question", "Status", "Answer"])
    for cell in gs[1]:
        cell.font = Font(bold=True)
    for g in gaps:
        gs.append([_safe(_cell(g.get(k))) for k in ("requirement_ref", "text", "status", "answer")])
    gs.column_dimensions["B"].width = 80
    info = wb.create_sheet("About")
    info.append([f"Suite: {suite_name}"])
    info.append(["Draft test cases. Not executed; no results are implied."])
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def _p(text: str, style) -> Paragraph:
    return Paragraph(escape(text).replace("\n", "<br/>"), style)


def cases_pdf(suite_name: str, cases: list[dict], gaps: list[dict]) -> bytes:
    styles = getSampleStyleSheet()
    small = styles["BodyText"].clone("small", fontSize=7.5, leading=9)
    out = io.BytesIO()
    doc = SimpleDocTemplate(
        out,
        pagesize=landscape(A4),
        leftMargin=10 * mm,
        rightMargin=10 * mm,
        topMargin=10 * mm,
        bottomMargin=10 * mm,
        title=suite_name,
    )
    cols = [
        "case_key",
        "requirement_ref",
        "scenario",
        "case_type",
        "priority",
        "test_data",
        "expected_result",
        "clarification",
        "review_status",
    ]
    labels = dict(CASE_COLUMNS)
    data = [[_p(labels[k], small) for k in cols]]
    data += [[_p(_cell(c.get(k)), small) for k in cols] for c in cases]
    table = Table(
        data,
        repeatRows=1,
        colWidths=[14 * mm, 16 * mm, 62 * mm, 18 * mm, 13 * mm, 25 * mm, 50 * mm, 52 * mm, 25 * mm],
    )
    table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.3, "#888888"),
                ("BACKGROUND", (0, 0), (-1, 0), "#d9f2ef"),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story = [
        _p(suite_name, styles["Title"]),
        _p("Draft test cases. Not executed; no results are implied.", styles["BodyText"]),
        Spacer(1, 4 * mm),
        table,
    ]
    if gaps:
        story += [Spacer(1, 6 * mm), _p("Open questions", styles["Heading2"])]
        story += [_p(f"• {g.get('text', '')} [{g.get('status', 'open')}]", styles["BodyText"]) for g in gaps]
    doc.build(story)
    return out.getvalue()


def ticket_pdf(title: str, fields_def: list[dict], body: dict[str, str]) -> bytes:
    styles = getSampleStyleSheet()
    out = io.BytesIO()
    doc = SimpleDocTemplate(out, pagesize=A4, title=title)
    story = [_p(title or "Ticket", styles["Title"])]
    for fd in fields_def:
        story.append(_p(fd["label"], styles["Heading3"]))
        story.append(_p(body.get(fd["key"], "Not provided"), styles["BodyText"]))
    doc.build(story)
    return out.getvalue()
