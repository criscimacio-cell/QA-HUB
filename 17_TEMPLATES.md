# Templates, scales and fallback rules (proposed v1.1)

## Severity scale (impact on the system/user) — suggestions only

| Level | Name | Definition | Fictional healthcare example |
|---|---|---|---|
| S1 | Critical | Data loss, wrong money or clinical/eligibility decision, security breach, or main flow blocked with no workaround | Claim paid to the wrong member; member data visible to another user |
| S2 | Major | Main feature wrong or blocked, a workaround exists | Medicine price not refreshed after service date change; user can re-enter the line to fix it |
| S3 | Minor | Secondary feature wrong, low impact | Export file name missing the date |
| S4 | Trivial | Cosmetic, text, alignment | Typo in a tooltip |

## Priority scale (how soon to fix) — business decides; app only suggests

| Level | Meaning |
|---|---|
| P1 | Fix now / blocks release or hotfix |
| P2 | Fix in current sprint |
| P3 | Fix when capacity allows |
| P4 | Backlog / nice to have |

Severity and priority are separate: a typo in a regulator-facing letter can be S4 but P1.

The app labels every suggestion "Suggested — confirm with team". It never writes a severity into the final ticket body without the user choosing it.

## Defect template (default, from v1.0, with field rules)

| Field | Required | Rule |
|---|---|---|
| Title | yes | `[Module] What is wrong — when/where`. Max ~100 chars. |
| Module | yes | |
| Environment | yes | e.g. SIT / UAT / Prod; build or version if known |
| Issue | yes | One or two sentences, facts only |
| Steps to Reproduce | yes | Numbered. Only steps the user actually described. Otherwise "Not provided". |
| Actual Result | yes | |
| SS/Video | no | Attachment reference or "Not provided". Never invented. |
| Expected Result | yes | Prefix "Proposed:" unless the user marks it as a confirmed rule and gives the source |
| Acceptance Criteria | no | Given/When/Then |
| Additional Notes | no | Assumptions, open questions, related tickets |

## Template-only fallback (no AI) — deterministic rules

1. User chooses ticket type (no automatic classification without AI).
2. Each required field left empty → value `Not provided` and the field key goes into `missing_fields`.
3. Title suggestion, if Title is empty: `[<Module>] <first sentence of Issue, max 80 chars>`.
4. Expected Result without a "confirmed" flag → prefixed `Proposed:`.
5. Output rendered in the chosen format (concise / detailed / Jira-ready). Jira-ready offers both flavours, chosen per ticket (Q-07): **Markdown** for Jira Cloud's editor, and **wiki markup** (`h3.`, `#` numbered lists, `||` table headers) for Jira Server/Data Center.

These rules are fully testable with fixed input → fixed output.

## Worked example — the medicine-price observation

Input (informal): "pag pinalitan ko yung service date, hindi nagbabago yung medicine price. claims module, UAT."

Template-only output:

```
Title: [Claims] Medicine price not refreshed after service date change
Module: Claims
Environment: UAT
Issue: Medicine price stays the same after the service date is changed.
Steps to Reproduce: Not provided
Actual Result: Medicine price remains unchanged after service date change.
SS/Video: Not provided
Expected Result: Proposed: Medicine price is recalculated based on the new service date. (Pending business confirmation.)
Acceptance Criteria: Not provided
Additional Notes:
  Open questions:
  - What should happen when no price exists for the new date?
  - Is manual price override allowed, and should it survive a date change?
  - Which price table/effective-date rule applies?
Missing fields: Steps to Reproduce, SS/Video, Acceptance Criteria
Suggested severity: S2 (confirm with team)
```

## Task template (from v1.0)

Title; Objective; Scope; Requirements; Acceptance Criteria; Dependencies; Open Questions. Required: Title, Objective, Acceptance Criteria.

## Short formats

| Type | Fields |
|---|---|
| Comment | Context (1 line); Finding; Next step / question |
| Clarification | Question; Why it matters (impact); Options if known; Needed by |
| Release announcement | Release/version; Date; Included items; Known issues; Contact |
| Test summary | Scope; Build/env; Executed / Passed / Failed / Blocked / Not run (counts entered by user, never generated); Open defects; Risks; Recommendation |
| Security finding | Title; Affected asset (test env only); Category (e.g. OWASP A01); Description; Impact; Steps (authorised test only); Evidence; Recommendation |

## Test case template

ID; Requirement ref; Module; Scenario; Type; Priority; Preconditions; Test data; Steps (action → expected per step); Expected result; Clarification; Review status (draft / reviewed / needs clarification).

There is no Actual Result or Pass/Fail column in the generated output. Those belong to execution, which the app does not claim to have done.
