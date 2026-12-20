---
key: manual.test-plans
track: manual
title: Test plans that people actually read
level: beginner
minutes: 15
prerequisites: [manual.scenarios-vs-cases]
reviewed_by: null
reviewed_on: null
---
## In plain words

A test plan answers five questions before testing starts: **what** will be tested, **what will not**, **how**, **with what** (environments, data, people), and **when is it done**. It is an agreement, not a ceremony. A one-page plan that the team reads beats a 30-page plan nobody opens.

## Everyday analogy

Planning a family trip. You decide where you are going, where you are *not* going this time, how you will travel, what to pack, and what "we made it" means. If you skip the plan, you find out at the airport that nobody brought the passports.

## Technical definition

A **test plan** documents the scope, approach, resources, schedule, risks and exit criteria for testing a release or feature.

Jargon used above:
- **Scope / out of scope**: what is and is not covered. Writing "out of scope" down protects you later.
- **Entry criteria**: what must be true before testing starts (e.g. build deployed, test data loaded).
- **Exit criteria**: what must be true to stop testing (e.g. no open Critical defects, all High-risk cases run).
- **Risk**: something that may go wrong, with how likely it is and how bad it would be.

## Why QA cares

- It makes trade-offs visible. If time is short, the plan shows what was skipped, so it is a team decision and not a silent one.
- It stops arguments at the end: "done" was agreed at the start.
- It surfaces blockers early: missing test accounts, no test environment, unclear requirements.

## Real-world example (fictional)

Fictional release "MediClaim Demo 3.2" changes how medicine prices are picked by service date. The one-page plan says:

- **In scope:** price lookup by service date, claim total, claim history screen.
- **Out of scope:** member registration (unchanged), mobile app (next release).
- **Approach:** boundary values on price start/end dates, decision table for co-pay, regression of claim submission.
- **Environment and data:** UAT environment, fictional members M-0001 to M-0003, price list with two periods.
- **Exit criteria:** all High-risk cases run, no open Critical or High defects, Medium defects reviewed with the product owner.
- **Risks:** price data in UAT may be outdated, so the owner of the price list must refresh it by Wednesday.

## Guided steps

1. Pick a small feature you know. Write one line each for in scope and out of scope.
2. List the test design techniques you will use (boundary values, decision table, exploratory).
3. Write the environment and test data you need. Mark anything you do not have yet as a blocker.
4. Write three exit criteria that someone else could check with a yes or no.
5. Write two risks, each with who can reduce it.

## Practice

Look at this exit criterion: "Testing is complete when the feature is stable." Rewrite it so that two different people would agree whether it is met. Then add one out-of-scope item that would surprise a stakeholder if it were left unwritten.

## Common mistakes

- Copying a long template and filling every heading with filler.
- No out-of-scope section, so everyone assumes everything was tested.
- Exit criteria that cannot be checked ("good quality", "stable").
- Writing the plan after testing, to look compliant.
- Never updating it when scope changes mid-sprint.

## Sample ticket or test case

**Plan summary (draft, for a sprint ticket comment)**

| Item | Value |
|---|---|
| Feature | Price by service date (fictional) |
| In scope | Price lookup, claim total, claim history |
| Out of scope | Registration, mobile app |
| Techniques | Boundary values, decision table, regression |
| Blockers | Refreshed UAT price list (owner: pricing team) |
| Exit | High-risk cases run; 0 open Critical/High |

## Recap

- A test plan answers what, what not, how, with what, and when done.
- Out of scope and exit criteria are the two parts that save you later.
- Short and current beats long and stale.
