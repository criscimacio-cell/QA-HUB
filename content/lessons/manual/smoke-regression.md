---
key: manual.smoke-regression
track: manual
title: Smoke, sanity and regression testing
level: beginner
minutes: 15
prerequisites: [foundations.test-levels-types]
reviewed_by: null
reviewed_on: null
---
## In plain words

Three kinds of check answer three different questions:
- **Smoke test**: "Is this build even worth testing?" A few quick checks that the main paths work.
- **Sanity test**: "Did this specific fix or change work?" A narrow check of one area.
- **Regression test**: "Did the change break something that used to work?" A wider check of existing features.

## Everyday analogy

After a mechanic works on your car: turning the key to see if it starts is a **smoke** test. Checking that the brakes they replaced now work is a **sanity** test. Checking that the radio, lights and air-con still work after the repair is a **regression** test.

## Technical definition

- **Smoke testing**: a shallow, broad set of checks on a new build to decide whether deeper testing can start. Often 10–30 minutes.
- **Sanity testing**: a narrow, focused check that a specific change or fix behaves as expected.
- **Regression testing**: re-running tests on existing functionality to detect unintended side effects of a change.

Jargon used above:
- **Build**: a version of the software deployed for testing.
- **Side effect**: a change in behaviour outside the area that was changed.
- **Regression suite**: the saved set of tests you re-run; it grows over time and needs pruning.

## Why QA cares

- A failed smoke test saves hours: you stop and send the build back instead of logging 20 defects caused by one broken login.
- Most production defects in mature systems are regressions: old features broken by new code.
- You cannot re-run everything every time. Choosing what to regress, based on what changed and what is risky, is a core QA skill.

## Real-world example (fictional)

Fictional "MediClaim Demo" build 3.2.1 fixes the medicine price lookup.

- **Smoke (15 minutes):** log in, open a member, create a claim, submit it, open claim history. All pass, so testing continues.
- **Sanity:** the fixed price lookup returns the right price for a service date on the day a new price starts.
- **Regression:** claim totals, co-pay, claim history, the monthly report that also reads prices. The report now shows old prices: a regression, because the fix changed a shared function.

## Guided steps

1. Write the five steps a user must be able to do for your system to be usable at all. That is your smoke test.
2. For a recent fix, write two checks that prove the fix works. That is your sanity test.
3. Ask the developer which shared code the fix touched. List every feature that uses it. That is the core of your regression scope.
4. Add the features with the highest business risk, even if unrelated.
5. Open **Knowledge → QA checklists and templates → Regression checklist before a release** and compare your list with it.

## Practice

A developer changed the date-formatting function used everywhere in the app. Decide: is a sanity check of the one screen they mentioned enough? Write the regression scope you would propose and why.

## Common mistakes

- Running a full regression on a build that fails smoke.
- Calling a smoke test "regression" in reports, so people think more was tested than was.
- A regression suite that only grows: hundreds of old cases, none removed, run partly and reported as "regression done".
- Not asking what the change touched, then guessing the regression scope.

## Sample ticket or test case

**Test case (draft)**

| Field | Value |
|---|---|
| ID | TC-SMK-001 |
| Requirement | Not provided (smoke suite) |
| Scenario | New build: submit a basic claim |
| Type | Smoke |
| Preconditions | Build deployed; fictional member M-0001 active |
| Steps | 1. Log in as test clerk. 2. Open M-0001. 3. Create claim for one medicine. 4. Submit. |
| Expected | Claim saved with status Submitted and appears in claim history |

## Recap

- Smoke: worth testing? Sanity: did this change work? Regression: did it break anything else?
- Stop on a failed smoke test.
- Regression scope comes from what changed, what shares that code, and what is risky.
