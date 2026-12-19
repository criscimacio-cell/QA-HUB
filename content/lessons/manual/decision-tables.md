---
key: manual.decision-tables
track: manual
title: Decision tables
level: intermediate
minutes: 25
prerequisites: [manual.equivalence-partitioning]
reviewed_by: null
reviewed_on: null
---
## In plain words

When the result depends on several conditions together ("if eligible AND pre-approved AND within the limit…"), list every combination in a table. Each column is one test. Missing or contradictory rules become obvious.

## Everyday analogy

A parent's rule for going out: homework done? chores done? back before 9? A small table with yes/no for each condition shows every case, including the one nobody discussed: homework done, chores not done, back before 9.

## Technical definition

A **decision table** has conditions (inputs) in rows and **rules** (combinations) in columns, with the resulting actions below. With *n* yes/no conditions there are 2ⁿ combinations. Combinations that are impossible or give the same result can be merged ("don't care", shown as –), but only when the business confirms it.

## Diagram

```
Conditions          R1  R2  R3  R4  R5  R6  R7  R8
Eligible             Y   Y   Y   Y   N   N   N   N
Pre-approved         Y   Y   N   N   Y   Y   N   N
Within limit         Y   N   Y   N   Y   N   Y   N
Action: Approve      X
Action: Partial          X?
Action: Reject               X   X   X   X   X   X
```

## Why QA cares

Requirements written as paragraphs hide combinations. A table forces the question "what happens in R2?", and the answer often is "nobody decided". You catch that before coding.

## Real-world example (fictional)

"MediClaim Demo" dental claim rule: approve if the member is eligible, the claim is pre-approved and the amount is within the benefit limit. The table shows R2 (eligible, pre-approved, over the limit). Is it rejected or paid up to the limit? The story did not say. The tester's question led to a new rule: pay up to the limit, and tell the member the remainder is their share.

## Guided steps

1. List the conditions in a rule (aim for 2 to 4).
2. Write all combinations (2ⁿ columns).
3. Fill in the expected action for each from the requirement.
4. Mark any column the requirement does not answer with "?" and raise a question.
5. Merge columns only after the business confirms they behave the same.

## Practice

Build a table for: "Free delivery if the order is over ₱1,000 or the customer is a member, except for remote areas." How many columns? Which one is unclear?

## Common mistakes

- Merging columns because they *seem* the same.
- Too many conditions in one table; split it.
- Testing only the "all yes" column.

## Sample ticket or test case

**Clarification request**

| Field | Value |
|---|---|
| Question | Eligible + pre-approved + amount over the benefit limit: reject, or pay up to the limit? |
| Table | Decision table rule R2 (attached) |
| Impact | 2 test cases blocked |

## Recap

- One column per combination; 2ⁿ for n yes/no conditions.
- Unanswered columns are questions, not guesses.
- Merge only what the business confirms.
