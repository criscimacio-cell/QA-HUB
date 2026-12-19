---
key: defects.writing-defect-tickets
track: defects
title: Writing a defect ticket developers can act on
level: beginner
minutes: 25
prerequisites: [defects.severity-priority]
reviewed_by: null
reviewed_on: null
---
## In plain words

A good defect ticket lets a developer who has never seen the problem reproduce it in minutes, without asking you anything. It states facts, not opinions, and it never invents details you did not observe.

## Everyday analogy

Calling the car repair shop. "My car is broken" wastes everyone's time. "On cold mornings, the engine clicks three times and does not start; after 10 minutes it starts normally" gets you a quick fix.

## Technical definition

The defect template in this app has: **Title** (`[Module] What is wrong — when/where`), **Module**, **Environment** (SIT/UAT/Prod, build), **Issue** (one or two factual sentences), **Steps to Reproduce** (numbered, only what you did), **Actual Result**, **SS/Video**, **Expected Result** (marked *Proposed* unless it is a confirmed rule with a source), **Acceptance Criteria**, **Additional Notes**. Anything you do not know is written **Not provided**.

## Why QA cares

Unclear tickets bounce back ("cannot reproduce"), lose days and damage trust. Invented details are worse: a developer may "fix" something that was never the problem.

## Real-world example (fictional)

Weak: "Price wrong in claims."

Strong:
- Title: [Claims] Medicine price not refreshed after service date change
- Environment: UAT, build 1.4.1
- Issue: After changing a claim's service date, the medicine line keeps the old price.
- Steps: 1. Open claim CLM-0007. 2. Change service date from 2026-01-10 to 2026-02-10. 3. Save.
- Actual: Paracetamol 500 mg stays ₱2.50.
- Expected: Proposed: price valid on 2026-02-10 (₱2.75 in the February price list).
- SS/Video: Not provided.

## Guided steps

1. Write your rough notes in the Tickets screen of this app.
2. Use **Fill with template** (works without AI) or **Draft with AI**.
3. Check every line. Anything the draft could not know must say *Not provided*.
4. Confirm or keep *Proposed* on the expected result.
5. Copy in your Jira format (Markdown for Jira Cloud, wiki markup for Jira Server/Data Center).

## Practice

Rewrite as a strong ticket: "eligibility not working for some members, pls check asap". What facts would you need to collect first?

## Common mistakes

- Opinions ("this is badly designed") instead of observations.
- Steps you did not actually do, copied from memory or guessed.
- Real patient names, member IDs or passwords in tickets. Use test data or mask them.
- One ticket with three different problems.

## Sample ticket or test case

```
Title: [Claims] Medicine price not refreshed after service date change
Module: Claims
Environment: UAT, build 1.4.1
Issue: After changing the service date, the medicine line keeps the old price.
Steps to Reproduce:
  1. Open claim CLM-0007 (test data)
  2. Change service date 2026-01-10 → 2026-02-10
  3. Save
Actual Result: Paracetamol 500 mg price stays ₱2.50
SS/Video: Not provided
Expected Result: Proposed: price valid on 2026-02-10 (₱2.75)
Additional Notes: Changing quantity does refresh the price.
```

## Recap

- Reproducible, factual, one problem per ticket.
- Unknown = Not provided; unconfirmed expected result = Proposed.
- No real patient data or secrets.
