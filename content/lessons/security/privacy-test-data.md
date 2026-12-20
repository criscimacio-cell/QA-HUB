---
key: security.privacy-test-data
track: security
title: Privacy and safe test data
level: beginner
minutes: 15
prerequisites: []
reviewed_by: null
reviewed_on: null
---
## In plain words

Testers handle data all day: in test environments, screenshots, tickets, spreadsheets and chats. In healthcare, a careless screenshot can expose a patient's diagnosis to people who should never see it. Safe habits are part of the job: use fictional data, remove what is not needed, and never copy production data around "just for testing".

## Everyday analogy

A clinic waiting room. You do not read a patient's chart out loud to ask a colleague a question; you say "the patient in room 3". Testing is the same: describe the problem without exposing the person.

## Technical definition

- **Personal data**: anything that identifies a person: name, address, phone, ID numbers, photos.
- **Sensitive (health) data**: diagnoses, medicines, test results. In the Philippines, the Data Privacy Act of 2012 treats health information as sensitive personal information; check your organisation's policy for what applies.
- **Synthetic data**: invented data that looks realistic but belongs to nobody.
- **Masking / redaction**: hiding or replacing parts of real data so a person cannot be identified.
- **Data minimisation**: use and keep only what the task needs.

Jargon used above:
- **Production data**: real data from the live system.
- **Evidence**: screenshots, logs and files attached to tickets.

## Why QA cares

- Tickets, chats and shared drives are read by many people and kept for years.
- Test environments are usually less protected than production, so real data there is at higher risk.
- A privacy incident caused by test evidence is still an incident.

## Real-world example (fictional)

A tester at fictional "MediClaim Demo" attaches a screenshot of a claim to a defect. The defect is about a wrong total, but the screenshot also shows the member's full name, address and diagnosis code. The ticket is visible to an external vendor. A redacted screenshot showing only the total and the claim ID would have proved the same defect.

## Guided steps

1. Use **Toolbox → Test patients** to create fictional patients for your test cases.
2. Before attaching a screenshot, ask: what does this need to prove? Crop to that.
3. Use **Toolbox → Redact screenshot** to black out names, IDs and anything else not needed.
4. In logs and request copies, mask tokens and cookies (**Toolbox → cURL to ticket** does this by default).
5. Open **Knowledge → QA checklists and templates → Privacy check for test evidence** and run through it once for a recent ticket.

## Practice

You need to reproduce a defect that only happens for one real member. Write the steps you would follow without copying their data into the ticket. Who would you ask, and what would you write instead of their name?

## Common mistakes

- Copying production data into a test environment without approval.
- Using real names of colleagues or relatives as "test" patients.
- Redacting with a highlighter-style transparent box that can be undone or read through.
- Pasting full logs into tickets instead of the few relevant lines.

## Sample ticket or test case

**Evidence note (draft, for a defect ticket)**

| Item | Value |
|---|---|
| Record | Claim ID only (no member name) |
| Screenshot | Cropped to the total; member details redacted |
| Logs | 6 relevant lines; tokens masked |
| Data source | Synthetic test patient "Test Patient Alpha" |
| Real-data needed? | No |

## Recap

- Use fictional data; if real data is unavoidable, follow your organisation's process.
- Show only what proves the defect: crop, redact, mask.
- Tickets and chats live long and travel far.
