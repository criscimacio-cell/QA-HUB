---
key: uat-release-readiness
title: UAT and release readiness sign-off
summary: Questions to answer before saying a release is ready.
group: Checklists
reviewed_by: null
---
A sign-off records what is known, not a promise that nothing is wrong.

## Coverage
- [ ] Every requirement in scope has at least one executed test case.
- [ ] Open questions about requirements are answered or listed as risks.
- [ ] Business users ran their key scenarios with realistic (not real patient) data.

## Defects
- [ ] No open critical (S1) defects.
- [ ] Open major (S2) defects each have an agreed decision: fix now, workaround, or accept for a later release.
- [ ] Known issues and workarounds are written for support and users.

## Readiness
- [ ] Deployment steps and rollback plan exist and were tried on a test environment.
- [ ] Data migration was rehearsed and its results checked.
- [ ] Monitoring and who-to-call during the release are agreed.
- [ ] Training or release notes reached the people who need them.

## Sign-off record
- [ ] Build or version tested:
- [ ] Environment:
- [ ] Not tested, and why:
- [ ] Recommendation (go / go with conditions / no-go):
- [ ] Signed by and date:
