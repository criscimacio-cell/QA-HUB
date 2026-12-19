---
key: foundations.sdlc-stlc
track: foundations
title: SDLC and STLC — where testing fits
level: beginner
minutes: 20
prerequisites: [foundations.qa-qc-testing]
reviewed_by: null
reviewed_on: null
---
## In plain words

Software is built in stages: someone decides what is needed, it is designed, built, tested, released and then maintained. That whole journey is the **SDLC**. Testing has its own smaller journey inside it, from reading the requirement to reporting results. That is the **STLC**.

## Everyday analogy

Building a house (SDLC): plan, design, build, inspect, hand over keys, repair over the years. The inspector has their own routine (STLC): read the plans, decide what to check, prepare a checklist, inspect, write the report.

## Technical definition

- **SDLC (Software Development Life Cycle)**: requirements → design → implementation → testing → deployment → maintenance. Models include waterfall (one stage after another) and iterative/Agile (short repeated cycles).
- **STLC (Software Testing Life Cycle)**: requirement analysis → test planning → test case design → test environment setup → test execution → test closure (summary and lessons learned).

## Diagram

```
SDLC: Requirements → Design → Build → Test → Release → Maintain
                         │                 ▲
STLC:  Analyse reqs → Plan → Design cases → Set up env → Execute → Close
```

## Why QA cares

- Testing can start at the requirements stage. A question asked then costs minutes; the same problem found in production costs days.
- Knowing the stage tells you what to ask for: requirements early, a build and test environment later, release notes at the end.

## Real-world example (fictional)

A new rule for "MediClaim Demo": claims for dental services need pre-approval.
- Requirement analysis: the tester asks "What happens to claims submitted before the rule starts?" Nobody had decided. Clarified before coding.
- Test design: cases for with/without approval, before/after the start date.
- Execution in UAT: one defect found; approval is not checked when the claim is edited.
- Closure: a short test summary lists what was tested, open defects and risks.

## Guided steps

1. Take any small requirement (for example "a member can download their claim history as PDF").
2. Write one question you would ask during requirement analysis.
3. List three test ideas (test design).
4. Write what you need before execution: environment, data, accounts.
5. Write two lines you would put in the test summary (closure).

## Practice

Put these STLC activities in order: execute tests, analyse requirements, write the test summary, design test cases, plan testing, prepare the test environment.

## Common mistakes

- Waiting for a finished build before reading the requirement.
- Skipping test closure: without a summary, nobody knows what was not tested.
- Thinking Agile means no planning. Agile teams still plan, in smaller pieces.

## Sample ticket or test case

**Clarification request**

| Field | Value |
|---|---|
| Question | Do dental claims submitted before the pre-approval start date need approval? |
| Context | New rule "dental claims require pre-approval" (fictional story DEN-12) |
| Impact | Decides expected results for 4 test cases |
| Needed by | Not provided |

## Recap

- SDLC is the full life of software; STLC is the testing journey inside it.
- Testing starts with requirement analysis, not with a build.
- Closure (a summary of what was and was not tested) is part of the job.
