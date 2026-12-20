---
key: performance.performance-basics
track: performance
title: "Performance basics: response time, throughput and percentiles"
level: beginner
minutes: 20
prerequisites: [web.devtools-console-network]
reviewed_by: null
reviewed_on: null
---
## In plain words

Performance testing asks: is the app fast enough, for enough people at once, for long enough? "Fast enough" needs a number agreed in advance, and "average speed" hides the slow experiences that users actually complain about. A few basic terms let you write performance requirements and read results without being a specialist.

## Everyday analogy

A clinic queue. **Response time** is how long one patient waits. **Throughput** is how many patients are seen per hour. **Concurrency** is how many are in the building at once. If the average wait is 10 minutes but one patient in twenty waits two hours, the average sounds fine and the complaints still come.

## Technical definition

- **Response time (latency)**: time from sending a request to receiving the full response.
- **Throughput**: requests (or transactions) completed per second or minute.
- **Concurrency**: users or requests active at the same moment.
- **Error rate**: share of requests that fail or time out.
- **Percentile**: p95 = 95% of requests were this fast or faster. p95 and p99 show the slow tail that averages hide.
- **Performance requirement (example)**: "Claim search returns in under 2 s at p95 with 50 concurrent clerks, error rate under 1%."

Jargon used above:
- **Baseline**: a measured result kept for comparison with later builds.
- **Bottleneck**: the part that limits speed (database, a slow API, CPU).

## Why QA cares

- "It feels slow" is not a defect report; "p95 went from 1.2 s to 4.8 s after build 517" is.
- Many performance problems appear only with realistic data volume, not with five test records.
- Functional testers can catch regressions early by noting response times in the Network tab.

## Real-world example (fictional)

Fictional "MediClaim Demo" claim search takes 0.4 s in the test environment with 200 claims. In UAT with a copy of realistic volume (500,000 synthetic claims), the average is 1.1 s but p95 is 6.2 s: searches without a date filter scan everything. The average would have passed a "2 seconds" requirement; the p95 shows one in twenty clerks waiting over six seconds.

## Guided steps

1. Find or write the performance requirement for one feature: response time, percentile, load and error rate. If none exists, raise a clarification.
2. Open DevTools → **Network**, perform the action and note the request's time. Repeat five times.
3. Note the data volume in the environment. Is it realistic?
4. Record the result with the build number as a baseline.
5. On the next build, repeat and compare. Report changes larger than you agreed with the team (e.g. 20%).

## Practice

These 10 response times were measured (seconds): 0.8, 0.9, 0.9, 1.0, 1.0, 1.1, 1.2, 1.3, 1.4, 7.5. Calculate the average, and say roughly what p90 is. Which number better describes what a clerk experiences, and why?

## Common mistakes

- Reporting only averages.
- Measuring with tiny data sets.
- Measuring once and calling it a result; times vary, so repeat.
- Testing performance against a production system without permission. Load can harm real users.

## Sample ticket or test case

**Defect (draft)**

| Field | Value |
|---|---|
| Title | Claim search p95 rose from 1.2 s to 6.2 s in build 517 |
| Environment | UAT, 500,000 synthetic claims (fictional) |
| Requirement | p95 under 2 s at 50 concurrent users (fictional NFR-04) |
| Measured | 200 searches without a date filter: avg 1.1 s, p95 6.2 s, errors 0% |
| Baseline | Build 512: avg 0.7 s, p95 1.2 s |

## Recap

- Response time, throughput, concurrency and error rate describe performance.
- Use percentiles (p95, p99), not only averages.
- Agree the requirement and data volume first; keep baselines per build.
