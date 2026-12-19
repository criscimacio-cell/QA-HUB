---
key: manual.scenarios-vs-cases
track: manual
title: Test scenarios vs test cases
level: beginner
minutes: 20
prerequisites: [foundations.test-levels-types]
reviewed_by: null
reviewed_on: null
---
## In plain words

A **test scenario** is *what* you want to check, in one line. A **test case** is *how* to check it: the data, the steps and the expected result, written so anyone can repeat it.

## Everyday analogy

A scenario is "check the car's brakes work in the rain". A test case is "wet the test track, drive at 40 km/h, press the brake fully, the car stops within 20 m".

## Technical definition

- **Test scenario**: a high-level description of a situation to test, usually traced to a requirement.
- **Test case**: a set of preconditions, inputs (test data), steps and expected results that checks one condition. Good cases are traceable (linked to a requirement), repeatable, independent and have a single clear expected result.

## Diagram

```
Requirement R-1 ──► Scenario S-1 "Reject claims for ineligible members"
                        ├─► TC-001 coverage ended yesterday
                        ├─► TC-002 coverage starts tomorrow
                        └─► TC-003 member never enrolled
```

## Why QA cares

Scenarios let you check coverage quickly with the team ("did we think of everything?"). Cases let anyone, including future you, repeat the test and get the same answer.

## Real-world example (fictional)

Requirement in "MediClaim Demo": "The system must reject a claim if the member is not eligible on the service date."
- Scenarios: reject ineligible member; accept eligible member; eligibility changes on the service date itself.
- One case: member M-0002, coverage end date 2026-01-14, service date 2026-01-15 → claim rejected with message "Member not eligible on service date".

## Guided steps

1. Copy a requirement into the Test Cases screen of this app.
2. Read the numbered statements (R-1, R-2…).
3. Write one scenario per statement in your own words.
4. For one scenario, write a full case: preconditions, data, steps, one expected result.
5. Mark anything you had to guess as a clarification question, not as the expected result.

## Practice

Turn "Search results should load fast" into a scenario and a case. You will get stuck on the expected result: what is "fast"? That is the point. Write the question you would ask.

## Common mistakes

- Expected results like "works correctly". State what you will see.
- Several checks in one case, so a failure does not say what failed.
- Inventing an expected result when the requirement is silent. Mark it "Not provided" and ask.

## Sample ticket or test case

| Field | Value |
|---|---|
| ID | TC-001 |
| Requirement | R-1 |
| Scenario | Reject claim when coverage ended before service date |
| Preconditions | Member M-0002, coverage end date 2026-01-14 |
| Test data | Service date 2026-01-15 |
| Steps | 1. Create claim for M-0002. 2. Enter service date 2026-01-15. 3. Submit. |
| Expected | Claim rejected; message "Member not eligible on service date" (wording to confirm) |

## Recap

- Scenario = what; case = how, with data, steps and one expected result.
- Trace every case to a requirement.
- Unknown expected result → clarification, not a guess.
