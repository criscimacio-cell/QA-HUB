---
key: environment-smoke-test
title: Test environment readiness (smoke test)
summary: Ten-minute check that a new build or environment is worth testing.
group: Checklists
reviewed_by: null
---
Run this first. If it fails, report the environment problem instead of raising many defects that all have the same cause.

- [ ] The application opens and shows the expected build/version.
- [ ] I can sign in with each test role I need.
- [ ] Test data I need exists (members, codes, prices, dates).
- [ ] The main screen of each module in scope loads without errors.
- [ ] One simple create–save–read works end to end.
- [ ] Integrations used in this test cycle respond (or are known to be stubbed).
- [ ] Dates and time zone on the server are what the tests expect.
- [ ] Emails or notifications go to a test mailbox, not to real people.
