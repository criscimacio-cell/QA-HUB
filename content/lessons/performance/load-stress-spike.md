---
key: performance.load-stress-spike
track: performance
title: Load, stress, spike and soak tests
level: intermediate
minutes: 20
prerequisites: [performance.performance-basics]
reviewed_by: null
reviewed_on: null
---
## In plain words

Different performance tests answer different questions. **Load**: does it cope with the expected busy day? **Stress**: where does it break, and does it break gracefully? **Spike**: what happens when everyone arrives at once? **Soak**: does it stay healthy over many hours? Picking the right one, with a realistic scenario, matters more than the tool.

## Everyday analogy

A clinic preparing for flu season. Load: a normal busy Monday. Stress: keep adding patients until the queue system fails, and see whether it fails safely. Spike: a bus of 40 patients arrives at 8:00. Soak: a full week of extended hours; do staff, supplies and systems hold up, or does something slowly run out?

## Technical definition

- **Load test**: run the expected peak load (e.g. 50 concurrent clerks) for a period and check response times and errors against requirements.
- **Stress test**: increase load beyond expectations until failure; find the breaking point and check recovery.
- **Spike test**: jump suddenly from low to high load and back.
- **Soak (endurance) test**: run normal load for hours to find leaks and slow degradation.
- **Workload model**: the mix of user actions and their rates, e.g. 60% search, 30% view claim, 10% submit.
- **Tools**: open-source examples include k6 and Apache JMeter; they simulate many users by sending requests.

Jargon used above:
- **Ramp-up**: gradually increasing virtual users.
- **Think time**: pauses between a simulated user's actions, as real users have.
- **Memory leak**: memory use that keeps growing until the system slows or crashes.

## Why QA cares

- Month-end billing, open enrolment and the start of clinic hours are real spikes.
- Systems that pass a load test can still fail ungracefully under stress, losing data instead of refusing politely.
- Soak problems (leaks, growing queues, full disks) only appear after hours.

## Real-world example (fictional)

Fictional "MediClaim Demo" passes a 1-hour load test at 50 clerks. A spike test from 5 to 150 clerks at 08:00 shows errors for 3 minutes while new server instances start. A 12-hour soak shows response time doubling every 4 hours: a cache that is never cleared. Neither defect appeared in the load test.

## Guided steps

1. Ask the business for real usage: peak users, busiest hours, the most common actions.
2. Write a workload model: actions, percentages and think time.
3. Choose test types: load always; spike if there are known rush hours; soak before long-running releases; stress to know the limit.
4. Agree pass criteria per test (p95, error rate, recovery time).
5. Agree the environment and schedule with the team. Never point load tools at shared or production systems without explicit permission.

## Practice

For a claims app used by 200 clerks, mostly between 08:00 and 10:00, with month-end billing on the last two days of each month: write which performance tests you would propose, the load for each, and one pass criterion each.

## Common mistakes

- Every virtual user doing the same action with no think time, which is unrealistic.
- Running load tests against a shared test environment during the day and blocking other testers.
- Reporting "it handled 500 users" without response times and error rates.
- Never testing recovery after the stress point.

## Sample ticket or test case

**Performance test case (draft)**

| Field | Value |
|---|---|
| ID | PT-SPK-01 |
| Type | Spike |
| Workload | 60% search, 30% view, 10% submit; think time 5–15 s |
| Load | 5 → 150 users in 1 minute; hold 15 minutes; back to 5 |
| Pass criteria | p95 under 3 s within 2 minutes of the spike; errors under 1%; no lost submissions |
| Environment | Dedicated performance environment, synthetic data |

## Recap

- Load = expected peak; stress = breaking point; spike = sudden rush; soak = long duration.
- Start from a realistic workload model and agreed pass criteria.
- Only load systems you have permission to load.
