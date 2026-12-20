---
key: automation.when-to-automate
track: automation
title: What to automate, and what not to
level: beginner
minutes: 15
prerequisites: [manual.smoke-regression]
reviewed_by: null
reviewed_on: null
---
## In plain words

Automated tests are programs that check the software for you. They are fast and tireless at repeating the same checks, and useless at noticing what nobody told them to check. Good automation picks the checks that are repeated often, stable, and costly to get wrong, and leaves exploration and judgement to people.

## Everyday analogy

A blood pressure machine at a clinic. It measures the same thing the same way, hundreds of times a day, and never gets bored. But it will not notice that the patient looks pale and confused. You want both the machine and the nurse.

## Technical definition

The **test automation pyramid** suggests many fast **unit tests** at the bottom, fewer **API/integration tests** in the middle, and a small number of slow **UI end-to-end tests** at the top.

Good candidates for automation:
- Regression checks run every release.
- Calculations and business rules with many data combinations.
- API contract checks.
- Smoke tests run on every build.

Poor candidates:
- Features still changing every sprint.
- One-off checks.
- Judging look and feel, wording, or usability.

Jargon used above:
- **Unit test**: checks one small piece of code in isolation, written mostly by developers.
- **End-to-end (E2E) test**: drives the real app through its UI like a user.
- **Maintenance cost**: the time to keep tests working as the app changes.

## Why QA cares

- Automation frees time for exploratory testing, where people find the surprising defects.
- Badly chosen automation costs more to maintain than it saves.
- Testers know which checks are repeated and risky; that knowledge decides what is worth automating.

## Real-world example (fictional)

The fictional "MediClaim Demo" team automated 300 UI tests clicking through every screen. Each release, 40 break because buttons moved, and fixing them takes two days. They replace most with 60 API tests for pricing and co-pay rules plus 15 UI smoke tests. Runs drop from 2 hours to 12 minutes, failures now usually mean real defects, and testers spend the saved time exploring.

## Guided steps

1. List the checks you repeat every release.
2. For each, score: how often it runs, how stable the feature is, how costly a miss would be.
3. Mark the level where it could be automated: unit, API or UI. Prefer the lowest level that can catch the problem.
4. Pick the top three. Those are your automation proposal.
5. Write down what must stay manual and why.

The **Practice → Automation lab** lets you write Python tests for a pricing rule once rootless Docker is set up.

## Practice

Classify each as automate at API level, automate at UI level, or keep manual: (1) co-pay calculation for 40 combinations of member type and medicine; (2) the claim form looks right on a small laptop; (3) login works on every build; (4) a new report the business is still redesigning.

## Common mistakes

- Trying to automate every manual test case one to one.
- Automating at the UI level what could be checked faster and more reliably at the API level.
- No owner for failing tests, so failures pile up and are ignored.
- Measuring automation by number of scripts instead of what they protect.

## Sample ticket or test case

**Automation candidate (draft)**

| Field | Value |
|---|---|
| Check | Co-pay for member type × medicine (40 combinations) |
| Runs | Every release and every pricing change |
| Stability | Rule stable for 6 months |
| Level | API test, data-driven from a table |
| Manual instead | Look of the co-pay line on the claim screen |
| Owner | QA, with developer review |

## Recap

- Automate checks that repeat, are stable and are costly to miss.
- Prefer the lowest level (unit, API) that catches the problem; keep UI tests few.
- People explore; automation repeats. You need both.
