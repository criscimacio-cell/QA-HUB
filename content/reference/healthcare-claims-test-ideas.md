---
key: healthcare-claims-test-ideas
title: Test ideas for healthcare claims and eligibility
summary: Common risk areas in claims, eligibility and pricing systems. Use fictional data only.
group: Test ideas
reviewed_by: null
---
General test ideas, not rules. Your system's actual rules come from its requirements; where they are silent, raise a question rather than assume.

## Eligibility
- Member active on the service date vs on the submission date.
- Coverage start date, end date, the day before start and the day after end.
- Age-based rules on the exact birthday, the day before, and for 29 February birthdays.
- Dependents: added, removed, or changing plan mid-period.
- Retroactive changes: coverage added or ended after a claim was already processed.

## Pricing and amounts
- Price looked up by service date when the price changed between service and submission.
- Quantity zero, one, maximum, and above maximum.
- Rounding of unit price × quantity, and of totals across many lines.
- Co-payment, limits and caps reached exactly, and exceeded by the smallest amount.
- Currency formatting and decimal separators in screens, exports and reports.

## Claims processing
- Duplicate submission of the same claim (same member, provider, date, item).
- Editing a claim after approval or rejection: allowed? audited?
- Status changes in the wrong order (approve after reject, cancel after payment).
- Unknown or inactive codes (medicine, procedure, provider).
- Very long claims (many lines) and claims with no lines.

## Privacy in testing
- Use fictional or masked data; never copy real patient records into tickets or notes.
- Check screens, logs, exports and error messages do not show more personal data than needed.
- Check one user cannot open another member's record by changing an ID.
