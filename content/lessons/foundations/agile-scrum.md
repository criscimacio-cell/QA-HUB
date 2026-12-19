---
key: foundations.agile-scrum
track: foundations
title: Agile and Scrum for testers
level: beginner
minutes: 20
prerequisites: [foundations.sdlc-stlc]
reviewed_by: null
reviewed_on: null
---
## In plain words

Agile teams build software in short cycles, usually one to four weeks, and show working results at the end of each. **Scrum** is the most common way to run those cycles. In Scrum, testing happens inside every cycle, not at the end of the project.

## Everyday analogy

Cooking for a family dinner by tasting as you go, instead of cooking every dish and tasting only at the table. Each small taste (a sprint) lets you fix the salt before it is too late.

## Technical definition

- **Sprint**: a fixed time-box (often 2 weeks) in which the team delivers a usable increment.
- **Product backlog**: the ordered list of work. **User story**: a backlog item written from the user's view ("As a … I want … so that …").
- **Ceremonies**: sprint planning, daily stand-up, sprint review (demo), retrospective (how to improve).
- **Definition of Done (DoD)**: the checklist every item must meet to count as done (for example: code reviewed, tests passed, no open S1/S2 defects).
- Roles: Product Owner (what and why), Scrum Master (process), Developers (everyone who builds, testers included).

## Diagram

```
Backlog → Sprint planning → [ build + test daily ] → Review → Retro → next sprint
                               ▲ stand-up each day
```

## Why QA cares

- You test stories as they finish, not all at the end. Ask for small, testable stories.
- Refinement and planning are where you ask "how will we test this?" and add acceptance criteria.
- The retrospective is your QA (process) moment: raise patterns, not blame.

## Real-world example (fictional)

Story in "MediClaim Demo": "As a clinic clerk I want to see a member's remaining benefit so I can tell them before treatment." In refinement the tester asks: "Remaining as of when: today, or the service date?" The Product Owner answers "service date". This becomes an acceptance criterion, and the tester designs cases for past, today and future dates.

## Guided steps

1. Pick a user story (real or the one above).
2. Write two questions you would ask in refinement.
3. Write two acceptance criteria based on the likely answers.
4. List what must be true for the story to meet the Definition of Done from a testing view.

## Practice

For each situation, name the Scrum event where it belongs: "We keep getting late builds on Thursdays"; "Is this story small enough for one sprint?"; "I am blocked: no test data in SIT".

## Common mistakes

- "Mini-waterfall": all coding in week one, all testing on the last two days.
- Accepting stories with no acceptance criteria.
- Staying silent in the retrospective about recurring quality problems.

## Sample ticket or test case

**User story with acceptance criteria**

| Field | Value |
|---|---|
| Story | As a clinic clerk I want to see a member's remaining benefit so I can tell them before treatment |
| AC1 | Given a service date, the remaining benefit is calculated as of that date |
| AC2 | If the member is not eligible on that date, show "Not eligible" instead of an amount |
| Open question | Does the amount include claims still pending approval? (Not provided) |

## Recap

- Scrum works in sprints; testing happens every sprint.
- Testers add most value early: refinement, acceptance criteria, Definition of Done.
- Retrospectives are where process (QA) improvements are raised.
