"""Rule-based requirement analysis and test-case drafting (FR-007, FR-008, AC05, AC17).

Works without AI. Every generated case is a draft; unclear behaviour is flagged as a
clarification instead of guessed.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

AMBIGUOUS = [
    "fast",
    "quickly",
    "quick",
    "slow",
    "user-friendly",
    "user friendly",
    "easy",
    "easily",
    "simple",
    "intuitive",
    "appropriate",
    "appropriately",
    "adequate",
    "sufficient",
    "reasonable",
    "as needed",
    "as appropriate",
    "if possible",
    "etc",
    "and/or",
    "flexible",
    "efficient",
    "robust",
    "normally",
    "usually",
    "generally",
    "some",
    "several",
    "many",
    "few",
    "approximately",
    "about",
    "around",
    "minimal",
    "maximize",
    "minimize",
    "optimal",
    "timely",
    "seamless",
    "properly",
    "correctly",
    "valid",
    "relevant",
    "large",
    "small",
]
_AMBIG_RE = re.compile(
    r"(?<![\w-])(" + "|".join(re.escape(t) for t in sorted(AMBIGUOUS, key=len, reverse=True)) + r")(?![\w-])",
    re.I,
)
_MODAL = re.compile(
    r"\b(shall|must|should|will|is required to|are required to|cannot|can not|must not|may not|needs? to)\b",
    re.I,
)
_SPLIT = re.compile(r"(?<=[.!?])\s+|\n+")
_NUM = r"(\d+(?:\.\d+)?)"
_BOUNDS = [
    ("between", re.compile(rf"\bbetween\s+{_NUM}\s*(?:\w+\s+)?and\s+{_NUM}", re.I)),
    (
        "min",
        re.compile(rf"\b(?:at least|minimum(?: of)?|min\.?|no (?:fewer|less) than)\s+{_NUM}", re.I),
    ),
    (
        "max",
        re.compile(
            rf"\b(?:at most|maximum(?: of)?|max\.?|up to|no more than|not exceed(?:ing)?)\s+{_NUM}",
            re.I,
        ),
    ),
    ("gt", re.compile(rf"\b(?:more than|greater than|over|above)\s+{_NUM}", re.I)),
    ("lt", re.compile(rf"\b(?:less than|fewer than|under|below)\s+{_NUM}", re.I)),
]
_ERROR_WORDS = re.compile(r"\b(error|invalid|fail|reject|denied|not allowed|message|warning)\b", re.I)


@dataclass
class Statement:
    ref: str
    text: str
    modal: str
    ambiguous: list[str] = field(default_factory=list)
    bounds: list[tuple[str, float, float | None]] = field(default_factory=list)


@dataclass
class Analysis:
    statements: list[Statement]
    other_sentences: list[str]
    ambiguous_terms: list[dict]
    gaps: list[dict]


def _num(s: str) -> float:
    v = float(s)
    return int(v) if v.is_integer() else v


def analyze(text: str) -> Analysis:
    sentences = [s.strip(" -*•\t") for s in _SPLIT.split(text or "") if s.strip(" -*•\t")]
    statements: list[Statement] = []
    others: list[str] = []
    for s in sentences:
        m = _MODAL.search(s)
        if not m:
            others.append(s)
            continue
        st = Statement(ref=f"R-{len(statements) + 1}", text=s, modal=m.group(1).lower())
        st.ambiguous = sorted({a.lower() for a in _AMBIG_RE.findall(s)})
        for kind, rx in _BOUNDS:
            for bm in rx.finditer(s):
                if kind == "between":
                    st.bounds.append((kind, _num(bm.group(1)), _num(bm.group(2))))
                else:
                    st.bounds.append((kind, _num(bm.group(1)), None))
        statements.append(st)

    ambiguous_terms = [
        {"term": t, "requirement_ref": st.ref, "sentence": st.text} for st in statements for t in st.ambiguous
    ]
    gaps: list[dict] = []
    for st in statements:
        for t in st.ambiguous:
            gaps.append(
                {
                    "requirement_ref": st.ref,
                    "text": f"{st.ref}: '{t}' is not measurable. What exact value or rule is meant?",
                }
            )
        if st.modal == "should":
            gaps.append(
                {
                    "requirement_ref": st.ref,
                    "text": f"{st.ref}: 'should' — is this mandatory (must) or optional?",
                }
            )
        for kind, a, b in st.bounds:
            if kind == "between":
                gaps.append(
                    {
                        "requirement_ref": st.ref,
                        "text": f"{st.ref}: are {a} and {b} themselves allowed (inclusive)?",
                    }
                )
    if statements and not any(_ERROR_WORDS.search(st.text) for st in statements):
        gaps.append(
            {
                "requirement_ref": None,
                "text": "No requirement says what happens on invalid input or failure. "
                "What should the user see?",
            }
        )
    if not statements:
        gaps.append(
            {
                "requirement_ref": None,
                "text": "No testable statement found (no shall/must/should/will). "
                "Is this a requirement or background information?",
            }
        )
    return Analysis(statements, others, ambiguous_terms, gaps)


def _boundary_values(kind: str, a: float, b: float | None) -> list[tuple[float, str, bool]]:
    """(value, label, accepted?) — 'accepted' is the plain reading of the rule, to confirm."""
    step = 1 if isinstance(a, int) and (b is None or isinstance(b, int)) else 0.01
    if kind == "between":
        return [
            (a - step, "below minimum", False),
            (a, "minimum", True),
            (b, "maximum", True),
            (b + step, "above maximum", False),
        ]
    if kind == "min":
        return [(a - step, "just below minimum", False), (a, "minimum", True)]
    if kind == "max":
        return [(a, "maximum", True), (a + step, "just above maximum", False)]
    if kind == "gt":
        return [(a, "equal to limit", False), (a + step, "just above limit", True)]
    return [(a - step, "just below limit", True), (a, "equal to limit", False)]


def _fmt(v: float) -> str:
    return str(round(v, 2)).rstrip("0").rstrip(".") if isinstance(v, float) else str(v)


def generate_cases(analysis: Analysis, module: str = "") -> list[dict]:
    cases: list[dict] = []
    seen: set[str] = set()

    def add(**case):
        if case["scenario"].lower() in seen:
            return
        seen.add(case["scenario"].lower())
        case.setdefault("module", module)
        case.setdefault("preconditions", "")
        case.setdefault("test_data", "")
        case.setdefault("steps", [])
        case.setdefault("clarification", None)
        case["review_status"] = "needs_clarification" if case["clarification"] else "draft"
        case["case_key"] = f"TC-{len(cases) + 1:03d}"
        case["source"] = "rules"
        cases.append(case)

    for st in analysis.statements:
        unclear = (
            f"Unclear terms: {', '.join(st.ambiguous)}. Define them before running this case."
            if st.ambiguous
            else None
        )
        negative_type = (
            "security" if re.search(r"\b(access|permission|role|authori[sz])", st.text, re.I) else "negative"
        )
        add(
            requirement_ref=st.ref,
            scenario=f"{st.ref} met: {st.text}",
            case_type="positive",
            priority="P1" if st.modal in ("shall", "must", "must not") else "P2",
            expected_result=f"Behaviour matches the requirement: {st.text}",
            clarification=unclear,
        )
        add(
            requirement_ref=st.ref,
            scenario=f"{st.ref} not met: condition in '{st.text}' is violated",
            case_type=negative_type,
            priority="P2",
            expected_result="Not provided — the requirement does not say what happens.",
            clarification=f"What should the system do when {st.ref} is not met (message, block, log)?",
        )
        for kind, a, b in st.bounds:
            for value, label, accepted in _boundary_values(kind, a, b):
                add(
                    requirement_ref=st.ref,
                    scenario=f"{st.ref} boundary: {_fmt(value)} ({label})",
                    case_type="boundary",
                    priority="P2",
                    test_data=f"value = {_fmt(value)}",
                    expected_result=("Accepted" if accepted else "Rejected")
                    + " (proposed from the wording; confirm the rule)",
                    clarification=(
                        f"Are {_fmt(a)} and {_fmt(b)} allowed (inclusive)?" if kind == "between" else None
                    ),
                )
    return cases
