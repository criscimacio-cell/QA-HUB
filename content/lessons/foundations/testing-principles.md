---
key: foundations.testing-principles
track: foundations
title: The seven testing principles
level: beginner
minutes: 20
prerequisites: [foundations.qa-qc-testing]
reviewed_by: null
reviewed_on: null
---
## In plain words

Seven short rules explain how testing really works, and stop common wrong expectations such as "just test everything".

## Everyday analogy

A doctor's check-up. A clean result does not prove you are perfectly healthy (principle 1). The doctor cannot run every possible test (principle 2), so they check early (3) and focus on where problems usually appear (4). Running the same blood test forever will miss new problems (5). A check-up for a marathon runner differs from one for a newborn (6). And a perfect result means little if you are being treated for the wrong illness (7).

## Technical definition

1. **Testing shows the presence of defects, not their absence.**
2. **Exhaustive testing is impossible**: use risk and techniques to choose tests.
3. **Early testing saves time and money** (shift left).
4. **Defects cluster**: a few modules usually hold most defects.
5. **Pesticide paradox**: the same tests repeated stop finding new defects; update them.
6. **Testing is context dependent**: a hospital billing system is tested differently from a game.
7. **Absence-of-errors fallacy**: bug-free software that does not meet user needs is still a failure.

## Why QA cares

These principles give you words to push back politely: "We cannot test every combination, so let's agree the riskiest ones" (2), or "Most defects this quarter were in pricing, so let's test pricing more" (4).

## Real-world example (fictional)

"MediClaim Demo" has 40 screens. In the last three releases, 70% of defects were in the pricing and eligibility modules (defect clustering). The team moves extra regression time to those modules and refreshes their test data each release (pesticide paradox), while the static "About" page gets only a smoke check.

## Guided steps

1. List the modules of a system you know.
2. Mark the ones where you found the most defects recently.
3. For the top one, write one new test idea that your current cases do not cover.
4. For the lowest-risk one, decide the lightest check that is still useful.

## Practice

Match each statement to a principle:
- "Our regression suite passed for 6 months and missed the new date bug."
- "The release had zero defects, but clerks could not use the new claim form."
- "We test infusion pump software more strictly than the internal lunch menu."

## Common mistakes

- Promising "100% tested". Say what was covered and what risk remains.
- Never updating old test cases.
- Spreading effort evenly instead of following risk and defect history.

## Sample ticket or test case

**Test summary excerpt**

| Field | Value |
|---|---|
| Scope | Pricing and eligibility regression (high risk); smoke check on other modules |
| Not tested | Bulk upload with more than 10,000 rows (no test data) |
| Risk | Medium: bulk upload changed in this release |
| Recommendation | Release with monitoring; test bulk upload in next sprint |

## Recap

- Testing finds defects; it cannot prove there are none.
- Choose tests by risk; you cannot test everything.
- Refresh tests, follow defect clusters, and check the software meets real needs.
