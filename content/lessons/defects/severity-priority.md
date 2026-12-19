---
key: defects.severity-priority
track: defects
title: Severity vs priority
level: beginner
minutes: 15
prerequisites: [defects.defect-lifecycle]
reviewed_by: null
reviewed_on: null
---
## In plain words

**Severity** is how bad the problem is for the system or user. **Priority** is how soon it should be fixed. They often match, but not always. The tester usually proposes severity; the business decides priority.

## Everyday analogy

At home, a small crack in the wall is low severity. If guests arrive tomorrow and it is right by the door, fixing the paint is high priority. A broken water heater is high severity, but if you are away on holiday for a month it may wait a few days.

## Technical definition

This app uses:
- Severity **S1 Critical** (data loss, wrong money or eligibility decision, security breach, main flow blocked with no workaround), **S2 Major** (main feature wrong, workaround exists), **S3 Minor**, **S4 Trivial** (cosmetic).
- Priority **P1** fix now / blocks release, **P2** this sprint, **P3** when capacity allows, **P4** backlog.

## Diagram

```
               low priority        high priority
high severity  rare crash in an    wrong claim amount
               unused report       (S1/P1)
low severity   tooltip typo        typo in a letter sent
               (S4/P4)             to the regulator (S4/P1)
```

## Why QA cares

Your suggested severity, with a clear reason, helps the team triage fast. Arguing about priority is not your job; giving facts that affect it (how many users, is there a workaround, money or patient impact) is.

## Real-world example (fictional)

"Medicine price not refreshed after service date change" in "MediClaim Demo": wrong amount shown, but the clerk can remove and re-add the line to fix it. Suggested **S2** (workaround exists). The business sets **P1** because month-end billing starts in two days and clerks will not know the workaround.

## Guided steps

1. For a defect, answer: does it cause wrong money, wrong eligibility, data loss or a security problem? If yes, consider S1.
2. Is there a workaround? If yes, S2 at most for main features.
3. Write your suggested severity and the one-line reason.
4. Leave priority to the team, but write the facts that affect it.

## Practice

Suggest severity: "Member B can see member A's claim by changing the URL"; "The export file name has no date"; "Claim search takes 40 seconds but works".

## Common mistakes

- Marking everything S1 to get attention; the scale stops meaning anything.
- Mixing up severity and priority in the same field.
- No reason given for the suggested severity.

## Sample ticket or test case

| Field | Value |
|---|---|
| Suggested severity | S2 Major (suggestion — confirm with team) |
| Reason | Wrong medicine amount shown; workaround: remove and re-add the line |
| Facts for priority | Affects all edited claims; month-end billing starts 2026-01-30 |

## Recap

- Severity = how bad; priority = how soon.
- Testers suggest severity with a reason; the business sets priority.
- Low severity can be high priority, and the reverse.
