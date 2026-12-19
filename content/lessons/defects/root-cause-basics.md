---
key: defects.root-cause-basics
track: defects
title: Root cause basics
level: intermediate
minutes: 20
prerequisites: [defects.writing-defect-tickets]
reviewed_by: null
reviewed_on: null
---
## In plain words

The **root cause** is the real reason a defect happened, not just where it showed up. Fixing only the symptom means it comes back somewhere else. Asking "why?" a few times usually gets you there.

## Everyday analogy

A wet floor under the sink. Mopping it is fixing the symptom. Finding the loose pipe joint is finding the root cause. Asking why the joint was loose (wrong part fitted) prevents the next leak.

## Technical definition

**Root cause analysis (RCA)** finds the underlying cause of a defect. A simple method is the **5 Whys**: ask "why?" repeatedly until you reach a cause you can act on, usually a process or understanding gap. Common root cause groups: unclear or missing requirement, design gap, coding mistake, data or configuration issue, environment difference, missing test.

## Diagram

```
Symptom: price wrong after date change
  why? → price not recalculated on date edit
  why? → recalculation only triggers on quantity edit
  why? → story only mentioned quantity
  why? → no AC asked "which date decides the price?"
Root cause: missing acceptance criterion (requirement gap)
```

## Why QA cares

Testers see patterns across many defects. Recording a likely root cause category helps the team fix the process (QA), not just the code (QC).

## Real-world example (fictional)

In "MediClaim Demo" the price defect was fixed in code, then reappeared in the bulk-edit screen. The 5 Whys showed the real cause: no requirement said which date decides the price. The team added the question to the pricing story template, and the bulk-edit screen was fixed before release.

## Guided steps

1. Pick a closed defect.
2. Write the symptom in one line.
3. Ask "why?" and write each answer, up to five times.
4. Stop when you reach something the team can change.
5. Name the category (requirement, design, code, data/config, environment, missing test).

## Practice

Do the 5 Whys for: "Login fails only in UAT, works in SIT." Which category do you expect?

## Common mistakes

- Stopping at "developer error". Ask why the mistake was possible.
- Blaming people instead of processes.
- Guessing a root cause and writing it as fact in the ticket; say "likely" until confirmed.

## Sample ticket or test case

| Field | Value |
|---|---|
| Symptom | Medicine price not refreshed after service date change |
| Likely root cause | Requirement gap: no rule on which date decides the price |
| Category | Requirement |
| Prevention | Add "which date decides the price?" to pricing story template |
| Confirmed by | Not provided |

## Recap

- Root cause is why it happened, not where it showed.
- Ask "why?" until you reach something you can change.
- Mark it "likely" until the team confirms.
