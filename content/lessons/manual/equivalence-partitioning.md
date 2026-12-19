---
key: manual.equivalence-partitioning
track: manual
title: Equivalence partitioning
level: beginner
minutes: 20
prerequisites: [manual.boundary-values]
reviewed_by: null
reviewed_on: null
---
## In plain words

Many inputs are treated the same way by the system. Instead of testing all of them, group inputs that *should* behave the same (a **partition**) and test one value from each group.

## Everyday analogy

A cinema charges by age group: child (under 12), adult (12 to 59), senior (60 and over). You do not need to test every age. One child, one adult and one senior cover the price rules, plus the boundaries between groups.

## Technical definition

**Equivalence partitioning (EP)** divides input or output values into classes the system should process the same way. Valid partitions are accepted; invalid partitions are rejected. Test at least one value per partition. EP is usually combined with boundary value analysis, which tests the edges between partitions.

## Diagram

```
Age:  invalid(<0) | child 0–11 | adult 12–59 | senior 60+ | invalid(non-number)
Test:     -1      |     7      |     30      |     72     |      "abc"
```

## Why QA cares

EP gives you fewer, smarter tests with clear reasons. When someone asks "why only five tests?", you can show that each covers a different rule.

## Real-world example (fictional)

"MediClaim Demo" co-payment by member type: regular 20%, senior 10%, indigent 0%. Partitions: regular, senior, indigent, plus invalid (unknown member type). Four cases cover the rule. A tester finds that members with the type "SENIOR" in capitals get 20%: the input was not normalised. That is a hidden partition the requirement did not mention.

## Guided steps

1. Pick an input with rules (type, age, amount, status).
2. List the valid partitions from the requirement.
3. List invalid partitions: empty, wrong type, unknown value, too long.
4. Pick one value per partition, then add boundaries between number partitions.

## Practice

Partition "Upload accepts PDF, JPG and PNG up to 10 MB". Hint: there are partitions for type and for size.

## Common mistakes

- Only testing valid partitions.
- Missing partitions hidden by format: capitals, spaces, leading zeros.
- Picking a partition value that sits on a boundary and then thinking you covered both.

## Sample ticket or test case

| ID | Partition | Test data | Expected |
|---|---|---|---|
| TC-020 | Regular | Member type REGULAR | Co-pay 20% |
| TC-021 | Senior | Member type SENIOR | Co-pay 10% |
| TC-022 | Indigent | Member type INDIGENT | Co-pay 0% |
| TC-023 | Invalid | Member type blank | Rejected; message Not provided (ask) |

## Recap

- Group inputs that should behave the same; test one per group.
- Include invalid partitions.
- Combine with boundary values for number ranges.
