---
key: advanced.release-readiness-metrics
track: advanced
title: Release readiness and honest QA metrics
level: advanced
minutes: 20
prerequisites: [advanced.risk-based-testing]
reviewed_by: null
reviewed_on: null
---
## In plain words

Near a release, someone asks QA: "Can we go live?" QA does not own that decision, but QA owns the honest picture: what was tested, what was found, what is still open, and what was not tested. Numbers help, but only numbers that mean something. "500 test cases passed" says little if the risky part had five.

## Everyday analogy

A doctor's report before surgery. The surgeon decides whether to operate, but relies on an honest report: test results, what is normal, what is worrying, and which tests could not be done. A report that only says "most results were fine" is useless, even if true.

## Technical definition

A **release readiness report** summarises:
- **Scope tested** against the plan, by risk level.
- **Results**: passed, failed, blocked, not run.
- **Open defects** by severity, each with a decision: fix now, fix later, accept.
- **Residual risk**: what was tested lightly or not at all.
- **Recommendation**: go, go with conditions, or no-go, with reasons. The decision belongs to the product owner or release board.

Metrics worth tracking:
- **Coverage of high-risk areas** (not total case count).
- **Open Critical/High defects** and their age.
- **Defect escape**: defects found after release that testing could have found.
- **Reopen rate**: fixes that did not fix.

Jargon used above:
- **Blocked**: could not be run because of something else (environment down, dependency missing).
- **Vanity metric**: a number that looks good but does not inform a decision, e.g. "tests executed".

## Why QA cares

- A clear report protects patients, the business and you: decisions are made with known risks.
- Metrics drive behaviour. Counting test cases rewards writing many small cases, not finding important defects.
- "Not tested" stated clearly is professional; "not tested" discovered later is a failure of trust.

## Real-world example (fictional)

Fictional "MediClaim Demo 3.2" readiness summary: high-risk price-by-date cases 24 of 24 run, 23 passed, 1 failed (High: price not refreshed when the date changes, fix in progress). Co-pay regression 18 of 20 run, 2 blocked (senior test accounts missing). Help page not tested. Recommendation: **no-go until the High defect is fixed and retested; go then, with the 2 blocked co-pay cases run first in the first hour after release, or accepted by the product owner.**

## Guided steps

1. Start from your test plan's scope and risk scores.
2. For each risk band, count run, passed, failed, blocked and not run.
3. List open defects with severity and the decision each needs.
4. Write residual risk in plain words: what could go wrong that you did not check.
5. Write a recommendation with conditions, and name who decides.
6. Compare with **Knowledge → QA checklists and templates → UAT and release readiness sign-off**.

## Practice

A manager asks for "the pass rate". Your pass rate is 96%, but the 4% that failed are all in claim totals. Write two sentences that answer the question honestly without hiding the risk.

## Common mistakes

- Reporting only pass percentages.
- Hiding blocked and not-run cases inside "remaining".
- Deciding go/no-go yourself, or refusing to give any recommendation.
- Measuring testers by number of defects logged, which rewards splitting and duplicates.

## Sample ticket or test case

**Release readiness (draft)**

| Item | Value |
|---|---|
| High-risk scope | 24/24 run; 23 passed; 1 failed (High, fix in progress) |
| Medium-risk scope | 18/20 run; 2 blocked (no senior test accounts) |
| Not tested | Help page text |
| Open defects | 1 High (must fix), 2 Low (accept, ticketed) |
| Recommendation | No-go until the High is fixed and retested |
| Decision by | Product owner (fictional) |

## Recap

- QA gives the honest picture; the business makes the call.
- Report by risk: run, passed, failed, blocked, not run, and residual risk.
- Prefer metrics that inform decisions over ones that look good.
