---
key: defects.acceptance-criteria
track: defects
title: Acceptance criteria
level: beginner
minutes: 20
prerequisites: [foundations.agile-scrum]
reviewed_by: null
reviewed_on: null
---
## In plain words

Acceptance criteria are the conditions a story must meet to be accepted. They turn "what we want" into checks everyone agrees on before work starts. Good criteria are testable: you can say yes or no.

## Everyday analogy

Ordering a cake: "chocolate, 8 inches, 'Happy 60th Lola' in white letters, ready by 3 p.m. Saturday". The baker and you both know exactly when the order is done.

## Technical definition

**Acceptance criteria (AC)** are specific, testable conditions for a user story. A common format is **Given / When / Then**:
- *Given* a starting situation,
- *When* an action happens,
- *Then* this observable result.
Each AC should be clear (no "fast", "user-friendly"), independent and checkable.

## Why QA cares

Your test cases come straight from AC. Weak AC means guessed expected results. Asking for better AC in refinement is the cheapest defect prevention you can do.

## Real-world example (fictional)

Story in "MediClaim Demo": "As a clerk I want the medicine price to follow the service date."
- AC1: Given a claim with a medicine line, when the service date is changed, then the line price is the price valid on the new service date.
- AC2: Given no price exists for the new date, when saving, then the system blocks the save and shows "No price for this date".
- Weak AC to avoid: "Prices should update correctly."

## Guided steps

1. Take a story without AC.
2. Write the main success path as Given/When/Then.
3. Add one AC for an error or missing-data case.
4. Replace any unmeasurable word ("fast", "easy") with a number or a question.
5. Check: can each AC be answered yes or no?

## Practice

Rewrite as testable AC: "The report should load quickly and look good on mobile."

## Common mistakes

- AC that describe the solution ("add a dropdown") instead of the behaviour.
- Only the happy path.
- Unmeasurable words that every tester reads differently.

## Sample ticket or test case

| AC | Given | When | Then |
|---|---|---|---|
| AC1 | A claim with a medicine line | The service date is changed | The line price is the price valid on the new date |
| AC2 | No price exists for the new date | The clerk saves | Save is blocked with "No price for this date" (wording to confirm) |

## Recap

- AC are agreed, testable conditions for "done".
- Given / When / Then keeps them clear.
- Include error cases; replace vague words with numbers or questions.
