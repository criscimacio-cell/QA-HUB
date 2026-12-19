# Traceability matrix (proposed v1.1)

Maps each functional requirement to acceptance criteria, backlog items and the **proposed** phase (see `08_ROADMAP.md`). "v1.0 gap" shows what was missing before v1.1.

| FR | Requirement | Acceptance | Backlog | Proposed phase | v1.0 gap |
|---|---|---|---|---|---|
| FR-001 | Dashboard | AC01, AC12 | QA-003 | 1 | none |
| FR-002 | Light/dark themes | AC02, AC12 | QA-004 | 1 | no explicit backlog item; covered by QA-004 |
| FR-003 | Local persistence | AC02, AC11 | QA-004 | 1 | none |
| FR-004 | Ticket generation | AC03, AC04 | QA-006, QA-007 | 1 (templates), 2 (AI) | none |
| FR-005 | Editable templates | AC03 | QA-006 | 1 | none |
| FR-006 | Ticket history | AC03, AC16 | QA-018 | 1 | history and versions had no AC |
| FR-007 | Test case generation | AC05 | QA-008 | 2 | none |
| FR-008 | Requirement analysis | AC17 | QA-019 | 2 | **no AC, no backlog** |
| FR-009 | Excel/PDF export | AC05, AC18 | QA-008, QA-020 | 2 | **PDF had no AC** |
| FR-010 | Academy | AC06 | QA-009 | 3 | none |
| FR-011 | Layman mode | AC06 | QA-009 | 3 | partial |
| FR-012 | Dictionary | AC19 | QA-009 | 3 | **no own AC** |
| FR-013 | Mentor | AC20 | QA-011 | 3 | **AC06 does not test mentor behaviour** |
| FR-014 | Quizzes | AC07 | QA-010 | 3 | none |
| FR-015 | Progress | AC07 | QA-010 | 3 | mastery formula missing (G-12) |
| FR-016 | Labs | AC08 | QA-012 | 4 | none |
| FR-017 | Guided exercises | AC21 | QA-012 | 4 | **no own AC** |
| FR-018 | Automation playground | AC22 | QA-013 | 4 | **no AC for isolation of executed code** |
| FR-019 | Toolbox | AC09, AC23 | QA-014 | 5 | **only upload safety tested, not tools** |
| FR-020 | Knowledge base | AC10 | QA-015 | 5 | none |
| FR-021 | Screenshot analysis | AC24 | QA-021 | 5 (hardware-gated) | **no AC** |
| FR-022 | Document analysis | AC24 | QA-021 | 5 (hardware-gated) | **no AC** |
| FR-023 | Backup/restore | AC11 | QA-005, QA-016 | 1 (backup), 5 (full) | none |
| NFR | Security, privacy, loopback | AC13, AC25 | QA-022 | every phase | **no backlog item** |
| NFR | Accessibility | AC12 | QA-017 | every phase | tested only at release in v1.0 |

## Rule

A pull request that adds a feature names the FR and AC it satisfies. A phase cannot close while any AC mapped to it lacks recorded evidence (test output, screenshot, or a written manual check with date).
