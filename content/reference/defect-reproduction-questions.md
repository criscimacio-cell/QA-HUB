---
key: defect-reproduction-questions
title: Defect reproduction and triage questions
summary: What to check before raising a defect, and what triage will ask.
group: Checklists
reviewed_by: null
---
## Before raising it
- [ ] I can reproduce it, or I wrote down how often it happens (e.g. 2 of 5 tries).
- [ ] I checked it is not test data, configuration or environment (compare with another environment or user).
- [ ] I searched existing tickets for a duplicate.
- [ ] I know which rule or requirement says the behaviour is wrong. If no rule exists, it is a question, not a defect.

## What the ticket needs
- [ ] One problem per ticket, with a title that says what is wrong and where.
- [ ] Environment, build/version, user role, and the test data used (fictional or masked).
- [ ] Numbered steps someone else can follow without asking you.
- [ ] Expected result with its source (requirement ID, rule, previous version).
- [ ] Actual result, with screenshot or log. Redact patient data and secrets first (Toolbox: Redact screenshot).
- [ ] Severity (impact) and priority (urgency) kept separate.

## Questions triage will ask
- Since when? Did it work in the previous build?
- Who is affected: everyone, one role, one data case?
- Is there a workaround?
- Does it corrupt or expose data, or only show it wrongly?
