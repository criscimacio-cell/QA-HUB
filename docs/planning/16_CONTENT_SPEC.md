# Academy content specification (proposed v1.1)

Lessons, quizzes and dictionary entries are plain files in Git under `content/`. Reasons: works offline without AI, every change is reviewable in a diff, and the owner can edit with any text editor.

## Layout

```
content/
  tracks.yaml                         # track order, titles, short descriptions
  lessons/foundations/qa-vs-qc.md     # one lesson per file
  quizzes/foundations/qa-vs-qc.yaml   # quiz for that lesson
  dictionary.yaml                     # glossary
```

## Lesson file format

Markdown with YAML front matter. The section headings are fixed so a linter (a small test) can check that every lesson meets the lesson contract in `02_ACADEMY_CURRICULUM.md`.

```markdown
---
key: api.what-is-an-api
track: api
title: What is an API?
level: beginner
minutes: 15
prerequisites: [web.frontend-vs-backend]
reviewed_by: null          # owner's initials once reviewed; unreviewed lessons show a banner
reviewed_on: null
---
## In plain words
## Everyday analogy
## Technical definition
## Diagram            (optional)
## Why QA cares
## Real-world example (fictional)
## Guided steps
## Practice
## Common mistakes
## Sample ticket or test case
## Recap
```

Linter rules (test `test_content_lint.py`): all required headings present and non-empty; every `prerequisites` key exists; every lesson has a quiz file; every term in a lesson that appears in `dictionary.yaml` links to it on first use; no real company names, real patient names, or ID numbers that match the PHI patterns in `14_SECURITY_PRIVACY.md`.

## Quiz file format

```yaml
lesson: api.what-is-an-api
pass_pct: 80
questions:
  - id: q1
    type: single        # single | multi | order | true_false
    prompt: "A user is logged in but opens another member's claim by changing the ID in the URL. Which control failed?"
    choices:
      - { id: a, text: Authentication }
      - { id: b, text: Authorization }
      - { id: c, text: Encryption }
    answer: [b]
    hint: "Logging in proves who you are. What decides what you may open?"
    explanation: "Authentication checks identity (who you are). Authorization checks permission (what you may access). The user is authenticated, but the system failed to check they may view that claim. This is called IDOR (Insecure Direct Object Reference)."
```

Rules: hint shown before the answer; explanation shown for both right and wrong answers; never "Wrong!" — use "Not quite" plus the explanation.

## Dictionary entry format

```yaml
- term: Regression testing
  plain: "Re-checking things that used to work, after a change, to make sure they still work."
  analogy: "After fixing a leaking pipe, you check the other taps still run."
  technical: "Re-execution of tests on changed software to detect defects introduced or uncovered by the change."
  related: [smoke-testing, retesting]
  taglish: "I-check ulit yung dating gumagana pagkatapos ng bagong change, baka may nasira."
```

## Seed dictionary (first 15 terms for Track 1 to 3)

QA, QC, Testing, Defect/Bug, Severity, Priority, Test case, Test scenario, Acceptance criteria, Regression testing, Smoke testing, Retesting, Boundary value analysis, Equivalence partitioning, Root cause.

## Confirmed content decisions (2026-12-19)

- First release: 15 lessons, Tracks 1–3 (Q-05). Reviewer: owner (Q-06).
- Taglish appears only in the reviewed `taglish` line of dictionary entries (Q-08). Lessons are English only. The `taglish` field is required for every dictionary entry, and the linter checks it.
- Mastery: quiz passed with ≥ 80% once (Q-09), so every quiz file uses `pass_pct: 80`.

## Content budget for the first Academy release

| Track | Lessons | Examples |
|---|---|---|
| 1 Foundations | 5 | QA vs QC vs testing; SDLC and STLC; Agile and Scrum for testers; the 7 testing principles; test levels and types |
| 2 Manual | 5 | Test scenarios vs cases; boundary values; equivalence partitioning; decision tables; exploratory testing |
| 3 Defects | 5 | Defect lifecycle; severity vs priority; writing a defect ticket; acceptance criteria; root cause basics |

15 lessons × (about 2 hours writing + 1 hour review) ≈ 45 hours. Tracks 4 to 12 are scheduled only after this is done and used.

## Full sample lesson

See `content/lessons/api/what-is-an-api.md` and its quiz `content/quizzes/api/what-is-an-api.yaml`. It is the reference example that follows every section of the lesson contract. Status: **draft, not reviewed**.
