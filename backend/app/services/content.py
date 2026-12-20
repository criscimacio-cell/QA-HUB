"""Academy content from content/ (docs/planning/16_CONTENT_SPEC.md).

Content is files in Git so it works without AI and every change is a reviewable diff.
`load_content` reads everything; `lint` lists every rule a file breaks.
"""

from __future__ import annotations

import hashlib
import random
import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml

from app.services.sensitive import scan_text

REQUIRED_SECTIONS = (
    "In plain words",
    "Everyday analogy",
    "Technical definition",
    "Why QA cares",
    "Real-world example (fictional)",
    "Guided steps",
    "Practice",
    "Common mistakes",
    "Sample ticket or test case",
    "Recap",
)
OPTIONAL_SECTIONS = ("Diagram",)
QUESTION_TYPES = ("single", "multi", "order", "true_false")
PASS_PCT = 80  # owner decision Q-09
_FRONT = re.compile(r"\A---\n(.*?)\n---\n(.*)\Z", re.S)
_HEADING = re.compile(r"^## (.+)$", re.M)


class ContentError(Exception):
    pass


@dataclass
class Lesson:
    key: str
    track: str
    title: str
    level: str
    minutes: int
    prerequisites: list[str]
    reviewed_by: str | None
    reviewed_on: str | None
    body: str
    sections: dict[str, str]
    path: str
    content_hash: str

    @property
    def reviewed(self) -> bool:
        return bool(self.reviewed_by)


@dataclass
class Quiz:
    lesson: str
    pass_pct: int
    questions: list[dict]
    path: str
    version_hash: str


@dataclass
class Reference:
    """A built-in QA checklist or template from content/reference/*.md."""

    key: str
    title: str
    summary: str
    group: str
    reviewed_by: str | None
    body: str
    path: str

    @property
    def reviewed(self) -> bool:
        return bool(self.reviewed_by)


@dataclass
class Content:
    tracks: list[dict] = field(default_factory=list)
    lessons: dict[str, Lesson] = field(default_factory=dict)
    quizzes: dict[str, Quiz] = field(default_factory=dict)
    terms: list[dict] = field(default_factory=list)
    dictionary_reviewed: bool = False
    references: dict[str, Reference] = field(default_factory=dict)
    problems: list[str] = field(default_factory=list)

    def lessons_in(self, track: str) -> list[Lesson]:
        """Lessons of a track in the order tracks.yaml lists them."""
        for t in self.tracks:
            if t.get("key") == track:
                return [self.lessons[k] for k in t.get("lessons") or [] if k in self.lessons]
        return []


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()[:16]


def _parse_lesson(path: Path, root: Path) -> Lesson:
    raw = path.read_bytes()
    m = _FRONT.match(raw.decode("utf-8"))
    if not m:
        raise ContentError(f"{path.relative_to(root)}: missing YAML front matter between --- lines")
    meta = yaml.safe_load(m.group(1)) or {}
    body = m.group(2).strip() + "\n"
    sections: dict[str, str] = {}
    parts = _HEADING.split(body)
    for i in range(1, len(parts), 2):
        sections[parts[i].strip()] = parts[i + 1].strip()
    return Lesson(
        key=str(meta.get("key", "")),
        track=str(meta.get("track", "")),
        title=str(meta.get("title", "")),
        level=str(meta.get("level", "")),
        minutes=int(meta.get("minutes") or 0),
        prerequisites=list(meta.get("prerequisites") or []),
        reviewed_by=meta.get("reviewed_by"),
        reviewed_on=str(meta["reviewed_on"]) if meta.get("reviewed_on") else None,
        body=body,
        sections=sections,
        path=str(path.relative_to(root)),
        content_hash=_sha(raw),
    )


def load_content(root: Path) -> Content:
    c = Content()
    if not root.is_dir():
        c.problems.append(f"Content folder not found: {root}")
        return c
    try:
        c.tracks = (yaml.safe_load((root / "tracks.yaml").read_text("utf-8")) or {}).get("tracks", [])
    except (OSError, yaml.YAMLError) as exc:
        c.problems.append(f"tracks.yaml: {exc}")
    for path in sorted((root / "lessons").rglob("*.md")):
        try:
            lesson = _parse_lesson(path, root)
        except (ContentError, yaml.YAMLError, UnicodeDecodeError) as exc:
            c.problems.append(str(exc))
            continue
        if lesson.key in c.lessons:
            c.problems.append(f"{lesson.path}: duplicate lesson key {lesson.key}")
            continue
        c.lessons[lesson.key] = lesson
    for path in sorted((root / "quizzes").rglob("*.yaml")):
        rel = str(path.relative_to(root))
        try:
            raw = path.read_bytes()
            data = yaml.safe_load(raw) or {}
        except (OSError, yaml.YAMLError) as exc:
            c.problems.append(f"{rel}: {exc}")
            continue
        quiz = Quiz(
            lesson=str(data.get("lesson", "")),
            pass_pct=int(data.get("pass_pct") or 0),
            questions=list(data.get("questions") or []),
            path=rel,
            version_hash=_sha(raw),
        )
        c.quizzes[quiz.lesson] = quiz
    for path in sorted((root / "reference").glob("*.md")):
        rel = str(path.relative_to(root))
        try:
            m = _FRONT.match(path.read_text("utf-8"))
            if not m:
                raise ContentError(f"{rel}: missing YAML front matter between --- lines")
            meta = yaml.safe_load(m.group(1)) or {}
        except (OSError, ContentError, yaml.YAMLError, UnicodeDecodeError) as exc:
            c.problems.append(str(exc))
            continue
        ref = Reference(
            key=str(meta.get("key", "")),
            title=str(meta.get("title", "")),
            summary=str(meta.get("summary", "")),
            group=str(meta.get("group", "Checklists")),
            reviewed_by=meta.get("reviewed_by"),
            body=m.group(2).strip() + "\n",
            path=rel,
        )
        if not ref.key or not ref.title or ref.key in c.references:
            c.problems.append(f"{rel}: missing or duplicate key/title")
            continue
        c.references[ref.key] = ref
    try:
        d = yaml.safe_load((root / "dictionary.yaml").read_text("utf-8")) or {}
        c.terms = list(d.get("terms") or [])
        c.dictionary_reviewed = bool(d.get("reviewed_by"))
    except (OSError, yaml.YAMLError) as exc:
        c.problems.append(f"dictionary.yaml: {exc}")
    c.problems.extend(lint(c))
    return c


def _lint_question(where: str, q: dict) -> list[str]:
    p: list[str] = []
    qtype = q.get("type")
    if qtype not in QUESTION_TYPES:
        return [f"{where}: type must be one of {', '.join(QUESTION_TYPES)}"]
    for k in ("id", "prompt", "hint", "explanation"):
        if not str(q.get(k) or "").strip():
            p.append(f"{where}: '{k}' is empty")
    answer = q.get("answer")
    if not isinstance(answer, list) or not answer:
        return p + [f"{where}: 'answer' must be a non-empty list"]
    if qtype == "true_false":
        if len(answer) != 1 or not isinstance(answer[0], bool):
            p.append(f"{where}: true_false answer must be [true] or [false]")
        return p
    ids = [str(ch.get("id")) for ch in q.get("choices") or []]
    if len(ids) < 2 or len(set(ids)) != len(ids):
        p.append(f"{where}: needs at least two choices with unique ids")
    if any(str(a) not in ids for a in answer):
        p.append(f"{where}: answer uses an id that is not a choice")
    if qtype == "single" and len(answer) != 1:
        p.append(f"{where}: single-choice answer must have exactly one id")
    if qtype == "order" and sorted(map(str, answer)) != sorted(ids):
        p.append(f"{where}: order answer must list every choice once")
    return p


def lint(c: Content) -> list[str]:
    p: list[str] = []
    track_keys = {t.get("key") for t in c.tracks}
    listed = {k: t.get("key") for t in c.tracks for k in t.get("lessons") or []}
    for k, tk in listed.items():
        if k not in c.lessons:
            p.append(f"tracks.yaml: track '{tk}' lists '{k}', which has no lesson file")
    for lesson in c.lessons.values():
        where = lesson.path
        for k in ("key", "track", "title", "level"):
            if not getattr(lesson, k):
                p.append(f"{where}: front matter '{k}' is empty")
        if lesson.track not in track_keys:
            p.append(f"{where}: track '{lesson.track}' is not in tracks.yaml")
        elif listed.get(lesson.key) != lesson.track:
            p.append(f"{where}: not listed under track '{lesson.track}' in tracks.yaml")
        if not lesson.key.startswith(f"{lesson.track}."):
            p.append(f"{where}: key must start with '{lesson.track}.'")
        if lesson.level not in ("beginner", "intermediate", "advanced"):
            p.append(f"{where}: level must be beginner, intermediate or advanced")
        for s in REQUIRED_SECTIONS:
            if not lesson.sections.get(s, "").strip():
                p.append(f"{where}: section '## {s}' is missing or empty")
        for s in lesson.sections:
            if s not in REQUIRED_SECTIONS and s not in OPTIONAL_SECTIONS:
                p.append(f"{where}: unknown section '## {s}'")
        for pre in lesson.prerequisites:
            if pre not in c.lessons:
                p.append(f"{where}: prerequisite '{pre}' does not exist")
        if lesson.key not in c.quizzes:
            p.append(f"{where}: no quiz file for {lesson.key}")
        for m in scan_text(lesson.body):
            p.append(f"{where}: looks like {m.label} ({m.excerpt}); use fictional data")
    for quiz in c.quizzes.values():
        where = quiz.path
        if quiz.lesson not in c.lessons:
            p.append(f"{where}: lesson '{quiz.lesson}' does not exist")
        if quiz.pass_pct != PASS_PCT:
            p.append(f"{where}: pass_pct must be {PASS_PCT} (owner decision Q-09)")
        if not quiz.questions:
            p.append(f"{where}: no questions")
        qids = [str(q.get("id")) for q in quiz.questions]
        if len(set(qids)) != len(qids):
            p.append(f"{where}: question ids must be unique")
        for q in quiz.questions:
            p.extend(_lint_question(f"{where} {q.get('id')}", q))
        text = yaml.safe_dump(quiz.questions, allow_unicode=True)
        for m in scan_text(text):
            p.append(f"{where}: looks like {m.label} ({m.excerpt}); use fictional data")
    slugs = [t.get("slug") for t in c.terms]
    if len(set(slugs)) != len(slugs):
        p.append("dictionary.yaml: slugs must be unique")
    for t in c.terms:
        where = f"dictionary.yaml {t.get('slug')}"
        for k in ("term", "slug", "plain", "analogy", "technical", "taglish"):
            if not str(t.get(k) or "").strip():
                p.append(f"{where}: '{k}' is empty")
        for r in t.get("related") or []:
            if r not in slugs:
                p.append(f"{where}: related '{r}' is not a dictionary slug")
        if t.get("lesson") and t["lesson"] not in c.lessons:
            p.append(f"{where}: lesson '{t['lesson']}' does not exist")
    return p


def terms_in(c: Content, lesson: Lesson) -> list[dict]:
    """Dictionary entries for this lesson or whose term appears in its text (first-use links)."""
    text = lesson.body.lower()
    out = []
    for t in c.terms:
        names = [n.strip().lower() for n in str(t["term"]).split("/")]
        if t.get("lesson") == lesson.key or any(re.search(rf"\b{re.escape(n)}\b", text) for n in names):
            out.append(t)
    return out


# ---- quizzes -------------------------------------------------------------------------


def public_question(q: dict) -> dict:
    """What the learner sees before answering: no answer, no explanation."""
    out = {"id": str(q["id"]), "type": q["type"], "prompt": q["prompt"], "hint": q.get("hint", "")}
    if q["type"] != "true_false":
        out["choices"] = [{"id": str(ch["id"]), "text": str(ch["text"])} for ch in q["choices"]]
    if q["type"] == "order":
        # Stored in answer order: shuffle with a fixed seed so the page is stable
        # between visits but never shows the answer order.
        ch = out["choices"]
        seed = int(hashlib.sha256(f"{q['id']}:{q['prompt']}".encode()).hexdigest(), 16)
        rng = random.Random(seed)  # noqa: S311 - display order only, not security
        shuffled = ch[:]
        while shuffled == ch:
            rng.shuffle(shuffled)
        out["choices"] = shuffled
    return out


def _normalise(qtype: str, value) -> list:
    if not isinstance(value, list):
        value = [value]
    if qtype == "true_false":
        return [v for v in value if isinstance(v, bool)][:1]
    return [str(v) for v in value]


def grade(quiz: Quiz, answers: dict[str, list]) -> dict:
    results = []
    correct_count = 0
    for q in quiz.questions:
        qid = str(q["id"])
        expected = _normalise(q["type"], q["answer"])
        given = _normalise(q["type"], answers.get(qid, []))
        if q["type"] == "multi":
            ok = set(given) == set(expected) and len(given) == len(set(given))
        else:
            ok = given == expected
        correct_count += ok
        results.append(
            {
                "id": qid,
                "correct": ok,
                "your_answer": given,
                "correct_answer": expected,
                "explanation": q["explanation"],
            }
        )
    total = len(quiz.questions) or 1
    score = correct_count * 100 // total
    return {
        "score_pct": score,
        "passed": score >= quiz.pass_pct,
        "pass_pct": quiz.pass_pct,
        "correct": correct_count,
        "total": len(quiz.questions),
        "results": results,
    }
