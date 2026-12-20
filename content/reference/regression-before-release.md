---
key: regression-before-release
title: Regression checklist before a release
summary: What to re-check when a build is about to go out, beyond the new feature itself.
group: Checklists
reviewed_by: null
---
Use this when a build is a release candidate. Tick what you covered and write down what you skipped and why: a skipped area is a risk the team should know about.

## Scope
- [ ] I have the list of changes in this build (release notes, merged tickets).
- [ ] I know which modules those changes touch, directly and through shared code (for example a shared pricing or date function).
- [ ] Fixed defects from this cycle are re-tested and closed or re-opened.

## Core flows (smoke)
- [ ] Sign in and sign out, including a wrong password and a locked account.
- [ ] The main create–view–edit–save flow of each changed module.
- [ ] Search and lists still load, sort and page correctly.
- [ ] Saving, cancelling and going Back do not lose or duplicate data.

## Areas that break quietly
- [ ] Dates: start/end of month, end of year, leap day, time zone of the server vs the user.
- [ ] Money and amounts: rounding, totals, zero, negative, very large values.
- [ ] Permissions: a user without the role cannot see or do the new thing (try the URL directly).
- [ ] Reports, exports and printouts that read the changed data.
- [ ] Integrations: files or messages sent to or read from other systems.
- [ ] Emails, SMS or notifications triggered by the changed flow.

## Data and environment
- [ ] Migrations ran on the test environment and old records still open.
- [ ] Test data covers old records (created before this release), not only new ones.
- [ ] Configuration and feature flags match what production will have.

## Close-out
- [ ] Open defects are listed with severity and a clear go / no-go recommendation.
- [ ] What was not tested is written down.
