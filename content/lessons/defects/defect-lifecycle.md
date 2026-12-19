---
key: defects.defect-lifecycle
track: defects
title: The defect lifecycle
level: beginner
minutes: 15
prerequisites: [foundations.test-levels-types]
reviewed_by: null
reviewed_on: null
---
## In plain words

A defect goes through stages from the moment you report it until it is closed: someone reviews it, a developer fixes it, you check the fix, and it is closed or reopened. Knowing the stages tells you what to do next and who is waiting on whom.

## Everyday analogy

A repair request at a condo. You report a leak (new), the admin assigns a plumber (assigned), the plumber fixes it (fixed), you check the tap (retest), and you either sign off (closed) or call again (reopened).

## Technical definition

A common lifecycle: **New → Triaged/Open → Assigned → In progress → Fixed (Ready for test) → Retest → Closed**, with side paths **Reopened** (fix did not work), **Rejected / Not a defect** (works as designed), **Duplicate** (already reported) and **Deferred** (fix later, risk accepted). Names differ between tools such as Jira; the ideas are the same.

## Diagram

```
New → Triaged → Assigned → In progress → Fixed → Retest ─┬─► Closed
                 │                                       └─► Reopened → Assigned
                 ├─► Rejected (works as designed)
                 ├─► Duplicate
                 └─► Deferred
```

## Why QA cares

- You own the start (a clear report) and the end (retest and close). Defects stuck in "Fixed" are waiting for you.
- A "Rejected" status is information: either the requirement was unclear, or your expected result was a guess.

## Real-world example (fictional)

"Medicine price not refreshed after service date change" in "MediClaim Demo": New (tester) → Triaged S2/P2 (team) → Fixed in build 1.4.2 (developer) → Retest in UAT passes, plus regression on claim totals → Closed. Two weeks later the same symptom appears for edited claims → a new defect linked to the old one, not a silent reopen months later.

## Guided steps

1. Open your team's tool and find the defect statuses it uses.
2. Map each to the stages above.
3. List defects in "Fixed / Ready for test" assigned to you.
4. For one, retest with the original steps, then run a small regression around it.
5. Close it with a comment: build, environment, what you checked.

## Practice

What status fits: "The developer says the screen works as the story says, but the story is wrong"? "The fix works in SIT but not in UAT"? "The business accepts the risk until next quarter"?

## Common mistakes

- Closing without saying which build and environment you retested in.
- Reopening a months-old defect for a new, different symptom.
- Arguing about "Rejected" instead of asking for the requirement source.

## Sample ticket or test case

**Retest comment**

| Field | Value |
|---|---|
| Result | Fixed: retest passed |
| Build / environment | 1.4.2 / UAT |
| Checked | Original steps; claim total; PDF statement |
| Not checked | Insurer feed (owned by integration team) |

## Recap

- New → triage → fix → retest → close, with reopen, reject, duplicate and defer paths.
- Testers own a clear start and a clear, evidenced close.
- A rejected defect often means a requirement question.
