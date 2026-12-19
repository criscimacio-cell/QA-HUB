---
key: foundations.test-levels-types
track: foundations
title: Test levels and test types
level: beginner
minutes: 20
prerequisites: [foundations.sdlc-stlc]
reviewed_by: null
reviewed_on: null
---
## In plain words

**Test levels** say *how big a piece* you test: one small part, parts working together, the whole system, or the system in the users' hands. **Test types** say *what you are checking*: does it work, is it fast, is it secure, does an old feature still work.

## Everyday analogy

Building a car. Testing a single spark plug is a unit test. Checking the engine with the gearbox is integration. Driving the finished car on a test track is system testing. Letting the customer drive before buying is acceptance testing. Whether you check speed, safety or fuel use is the test *type*.

## Technical definition

Levels:
- **Unit (component)**: smallest testable part, usually by developers.
- **Integration**: interfaces and data passing between components or systems.
- **System**: the complete system against requirements.
- **Acceptance (UAT)**: users or business confirm it is fit for use.

Types:
- **Functional**: what the system does. **Non-functional**: how well (performance, security, usability, accessibility).
- **Regression**: re-check existing features after a change. **Smoke**: a quick check that the build is stable enough to test. **Retesting (confirmation)**: check a specific fixed defect.

## Diagram

```
           Acceptance   ← business/users
         System          ← whole product
       Integration       ← parts together
     Unit                ← smallest parts (many, fast)
Types (any level): functional · performance · security · regression · smoke …
```

## Why QA cares

- Choosing the right level avoids waste: a rounding rule is cheapest to check in a unit test; a claim travelling from clinic to insurer needs integration testing.
- Saying "smoke", "regression" or "retest" correctly sets expectations for how long testing takes.

## Real-world example (fictional)

A fix for the "medicine price not refreshed after service date change" defect in "MediClaim Demo":
- Retest: confirm the exact defect is fixed.
- Regression: re-check price display, claim totals and the PDF statement.
- Integration: confirm the corrected price reaches the insurer feed.
- Smoke on the new build first, to make sure login and claim search work at all.

## Guided steps

1. Take one recent change you tested.
2. Write which level(s) you tested at.
3. Write which types you used (retest, regression, smoke, functional…).
4. Write one level or type you skipped, and the risk of skipping it.

## Practice

Name the type: "Login and claim search still open on the new build before deeper testing"; "Re-run the price defect's steps after the fix"; "Check 200 clerks can submit claims at 9 a.m."

## Common mistakes

- Calling every re-run "regression". Re-running one fixed defect is retesting.
- Skipping the smoke test and losing hours on a broken build.
- Assuming unit tests by developers make system testing unnecessary.

## Sample ticket or test case

**Test case (regression)**

| Field | Value |
|---|---|
| ID | TC-REG-014 |
| Type | Regression / functional |
| Scenario | Claim total uses the corrected medicine price after service date change |
| Steps | 1. Open claim with medicine line. 2. Change service date. 3. Open claim summary. |
| Expected | Line price and claim total both use the price valid on the new service date |

## Recap

- Levels: unit → integration → system → acceptance.
- Types: functional and non-functional; smoke, regression and retesting are different things.
- Pick the cheapest level that can catch the risk.
