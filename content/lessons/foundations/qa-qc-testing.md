---
key: foundations.qa-qc-testing
track: foundations
title: QA, QC and testing — what is the difference?
level: beginner
minutes: 15
prerequisites: []
reviewed_by: null
reviewed_on: null
---
## In plain words

These three words are often used as if they mean the same thing. They do not.

- **QA (Quality Assurance)** is about the *process*: doing things in a way that makes mistakes less likely in the first place.
- **QC (Quality Control)** is about the *product*: checking the finished thing to find what is wrong.
- **Testing** is one of the main ways to do QC: you use the software on purpose to see if it behaves as expected.

## Everyday analogy

A bakery. QA is the recipe card, the checked oven temperature and the rule "wash hands before baking": it prevents bad bread. QC is tasting a loaf from each batch before it goes on the shelf: it catches bad bread. Testing is the actual tasting.

## Technical definition

- **Quality Assurance**: planned activities that give confidence a product will meet requirements, by improving the processes used to build it (reviews, standards, checklists, training).
- **Quality Control**: activities that check a work product against requirements to find defects (testing, inspections).
- **Testing**: executing a component or system, or examining it, to find defects and to check it meets its requirements.

## Diagram

```
QA (prevent)  ──► better process ──► fewer defects made
QC (detect)   ──► check product  ──► defects found before users find them
   └─ Testing is the main QC activity
```

## Why QA cares

Your job title may say "QA" while most of your day is testing (QC). Knowing the difference helps you suggest process fixes, such as "we keep getting price bugs, so let's add a review checklist for pricing rules", not only report the next bug.

## Real-world example (fictional)

In the fictional "MediClaim Demo" system, testers keep finding that medicine prices are wrong after a service date change.
- QC/testing: each sprint, testers find and report the price bug again.
- QA: the team adds an acceptance criterion template that always asks "Which date decides the price?" and a unit test for date-based pricing. The bug stops coming back.

## Guided steps

1. Think of the last three defects you found (real or practice).
2. For each, write one line: "Found by testing" (QC).
3. For each, write one possible process change that might have prevented it (QA).
4. Compare: which change would prevent the most future defects?

## Practice

Label each activity QA or QC:
- Reviewing requirements for unclear words before coding starts.
- Running regression tests before a release.
- Writing a coding standard for date handling.
- Checking a hotfix in UAT.

## Common mistakes

- Saying "QA will find all the bugs". Testing reduces risk; it never proves there are no defects.
- Thinking QA only starts after coding. Reviewing requirements early is the cheapest QA.
- Blaming testers for escaped defects instead of asking which process step let them through.

## Sample ticket or test case

**Improvement suggestion (task)**

| Field | Value |
|---|---|
| Title | [Process] Add "which date decides the price?" to pricing acceptance criteria |
| Reason | Medicine price defects found in 3 sprints in a row (fictional) |
| Proposal | Template line in every pricing story; unit test for date-based price lookup |
| Owner | Not provided |

## Recap

- QA prevents defects by improving the process.
- QC detects defects by checking the product.
- Testing is the main QC activity, and testers can also contribute to QA.
