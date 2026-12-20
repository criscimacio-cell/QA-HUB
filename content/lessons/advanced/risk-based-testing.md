---
key: advanced.risk-based-testing
track: advanced
title: "Risk-based testing: deciding what to test first"
level: intermediate
minutes: 20
prerequisites: [manual.test-plans, defects.severity-priority]
reviewed_by: null
reviewed_on: null
---
## In plain words

You never have time to test everything. **Risk-based testing** means spending your time where failure is most likely and would hurt most. You score each area on two things, **likelihood** and **impact**, test the highest scores first and deepest, and tell people clearly what got less testing.

## Everyday analogy

Packing for a trip with a small bag. Passport, medicine and phone go in first: losing them would ruin the trip. The fifth shirt goes in only if there is room. You do not pack in the order you see things; you pack by what would hurt to be without.

## Technical definition

**Risk = likelihood × impact.** Score each from 1 (low) to 3 (high), giving 1 to 9.

- **Likelihood** rises with: new or heavily changed code, complex logic, many integrations, past defects in the area, unclear requirements, rushed work.
- **Impact** rises with: money, patient safety or privacy, legal duties, many users affected, no workaround.

Then: 7–9 test deeply first; 4–6 test normally; 1–3 light checks or accept the risk, and say so.

Jargon used above:
- **Risk register**: a simple table of areas, scores, planned testing and owner.
- **Residual risk**: what remains after testing, which the team accepts knowingly.

## Why QA cares

- It turns "we ran out of time" into "we chose, and here is what was covered less".
- It gives a defensible answer when a manager asks "why did you test this before that?"
- It points regression and automation effort where it pays back most.

## Real-world example (fictional)

A fictional release changes medicine pricing by service date and also tweaks the help page.

| Area | Likelihood | Impact | Score | Plan |
|---|---|---|---|---|
| Price by service date | 3 (new logic) | 3 (money) | 9 | Boundary values, decision table, data checks |
| Claim total and co-pay | 2 (shares price code) | 3 (money) | 6 | Regression set |
| Claim history screen | 2 | 2 | 4 | Normal checks |
| Help page text | 1 | 1 | 1 | Quick read; risk accepted |

The tester runs the 9 first. When the sprint is cut short, the help page is untested, and the release note says so.

## Guided steps

1. List the areas a release changes, plus any area that shares code or data with them.
2. Score likelihood 1–3 for each, writing one reason.
3. Score impact 1–3 for each, writing one reason. Ask the product owner if unsure.
4. Multiply, sort from highest to lowest, and choose a test depth for each band.
5. Before release, list what scored low and got light testing. Share it: that is the residual risk.

## Practice

Score these for a claims system and order them: (1) a new export of claims to the insurer, (2) a colour change on the dashboard, (3) a fix to the co-pay rule for seniors, (4) a new optional "notes" field on claims. Write one reason per score. Where would two reasonable testers disagree?

## Common mistakes

- Scoring everything high, so nothing is prioritised.
- Scoring alone. Developers know likelihood; the business knows impact.
- Never revisiting scores when new information arrives, like a cluster of defects in a "low" area.
- Keeping residual risk to yourself instead of reporting it.

## Sample ticket or test case

**Risk summary (draft, for a release ticket)**

| Item | Value |
|---|---|
| Highest risks tested deeply | Price by service date (9), claim total and co-pay (6) |
| Normal coverage | Claim history (4) |
| Light / not tested | Help page text (1) |
| Residual risk | Help page wording unchecked; no user impact on claims |
| Decision needed | Product owner to accept residual risk before release |

## Recap

- Risk = likelihood × impact; test the highest first and deepest.
- Score with developers and the business, with a reason per score.
- Report what got less testing; that is honest, not a failure.
