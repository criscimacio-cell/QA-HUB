---
key: manual.exploratory-testing
track: manual
title: Exploratory testing
level: intermediate
minutes: 20
prerequisites: [manual.scenarios-vs-cases]
reviewed_by: null
reviewed_on: null
---
## In plain words

Exploratory testing means learning about the software, designing tests and running them at the same time, guided by what you notice. It is not random clicking: it has a goal, a time limit and notes.

## Everyday analogy

A detective at a scene. There is no fixed script; each clue decides the next question. But the detective still has a case to solve and writes everything down.

## Technical definition

**Exploratory testing**: simultaneous learning, test design and execution. It is usually run in **time-boxed sessions** (for example 60 minutes) with a **charter**: a short mission such as "Explore claim editing with date changes to discover pricing problems". Notes record what was tested, defects, questions and ideas for scripted cases.

## Why QA cares

Scripted cases check what someone thought of in advance. Exploration finds what nobody thought of: odd combinations, confusing screens, slow pages. Many serious defects are found this way.

## Real-world example (fictional)

Charter: "Explore editing a submitted claim in 'MediClaim Demo' to discover what is recalculated and what is not." In 45 minutes the tester finds that changing the service date does not refresh the medicine price, but changing the quantity does. That is the defect used in the Ticket Studio examples. Session notes also list two questions and one new scripted case.

## Guided steps

1. Write a one-line charter: Explore *target* with *resources* to discover *information*.
2. Set a timer (30 to 60 minutes).
3. Test, and write short notes as you go: what you tried, what you saw.
4. Stop when the timer ends. Sort notes into defects, questions and new case ideas.
5. Turn each defect into a ticket in Ticket Studio.

## Practice

Write charters for: a new "download claim history" button; a login page after a password-rule change; an upload screen.

## Common mistakes

- No charter, so the session wanders.
- No notes, so a defect cannot be reproduced later.
- Treating exploration as a replacement for all scripted regression.

## Sample ticket or test case

**Session note**

| Field | Value |
|---|---|
| Charter | Explore claim editing with date changes to discover pricing problems |
| Duration | 45 min |
| Defects | Medicine price not refreshed after service date change |
| Questions | Should approved claims be editable at all? |
| New case ideas | Change service date across a price-list change date |

## Recap

- Explore with a charter, a time box and notes.
- It finds what scripted tests miss.
- Turn findings into tickets, questions and new scripted cases.
