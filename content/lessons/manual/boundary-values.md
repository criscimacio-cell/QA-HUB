---
key: manual.boundary-values
track: manual
title: Boundary value analysis
level: beginner
minutes: 20
prerequisites: [manual.scenarios-vs-cases]
reviewed_by: null
reviewed_on: null
---
## In plain words

Defects love edges. If a rule says "1 to 30", the mistakes usually happen at 0, 1, 30 and 31, not at 15. **Boundary value analysis** means testing exactly at and just beyond each edge.

## Everyday analogy

A ride with a height limit "at least 120 cm". The staff do not worry about a 180 cm adult. The arguments happen with children who are 119, 120 or 121 cm tall.

## Technical definition

For a range with minimum *min* and maximum *max*, test:
- *min − 1* (should be rejected), *min* (accepted), *max* (accepted), *max + 1* (rejected).
This is "two-value" boundary analysis. A three-value version also tests *min + 1* and *max − 1*. Boundaries exist for numbers, dates, lengths of text, counts and amounts.

## Diagram

```
   rejected | accepted ............ accepted | rejected
      0     |   1                      30    |   31
            ^ min                      max ^
```

## Why QA cares

Off-by-one mistakes (`<` instead of `<=`) are among the most common defects, and boundaries are cheap to test: four values can cover what fifty random values would miss.

## Real-world example (fictional)

"MediClaim Demo" rule: "Quantity per medicine line must be between 1 and 30."
Cases: 0 → rejected, 1 → accepted, 30 → accepted, 31 → rejected. A tester finds 30 is rejected: the code used `< 30`. Also ask: is 30 included? "Between" is ambiguous, so this app's requirement check flags it.

## Guided steps

1. Find every limit in a requirement (numbers, dates, text length, file size).
2. For each, write min − 1, min, max, max + 1.
3. Check whether the requirement says inclusive or exclusive. If not, add a question.
4. Paste "between 1 and 30" into the Test Cases screen and compare its boundary cases with yours.

## Practice

Write the boundary values for: "Password must be 8 to 64 characters"; "Claims can be filed up to 90 days after the service date"; "Upload must not exceed 20 MB".

## Common mistakes

- Testing only the middle value.
- Forgetting date boundaries such as the last day of the month or a leap day.
- Assuming "between" is inclusive without asking.

## Sample ticket or test case

| ID | Test data | Expected |
|---|---|---|
| TC-010 | Quantity 0 | Rejected: "Quantity must be 1 to 30" (wording to confirm) |
| TC-011 | Quantity 1 | Accepted |
| TC-012 | Quantity 30 | Accepted (if inclusive; confirm) |
| TC-013 | Quantity 31 | Rejected |

## Recap

- Test at and just outside every edge.
- Numbers, dates, lengths and sizes all have boundaries.
- Unclear inclusive/exclusive wording is a clarification question.
