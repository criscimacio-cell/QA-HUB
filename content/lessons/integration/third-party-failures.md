---
key: integration.third-party-failures
track: integration
title: "When the other system fails: timeouts, retries and duplicates"
level: intermediate
minutes: 20
prerequisites: [integration.data-flow-mapping, api.http-methods-status]
reviewed_by: null
reviewed_on: null
---
## In plain words

Your app depends on systems it does not control: the insurer's API, a payment gateway, an SMS service. They will be slow, down, or answer strangely, sometimes. A well-built app handles that calmly: it tells the user what happened, does not lose or double data, and recovers. Testing those unhappy paths is where integration testing earns its keep.

## Everyday analogy

Sending a prescription to an outside pharmacy by phone. The line is busy (unavailable), the pharmacist puts you on hold forever (timeout), or the call drops mid-sentence and you are not sure they wrote it down (unknown outcome). Calling back is sensible, but if they did write it down, you have now ordered twice (duplicate).

## Technical definition

- **Timeout**: the app stops waiting after a set time. The other side may still complete the request.
- **Retry**: sending again after a failure. Safe only if the operation is **idempotent** or carries an **idempotency key** so the receiver can ignore repeats.
- **Fallback / degraded mode**: what the app does while the dependency is down (queue the request, show cached data, let the user continue later).
- **Circuit breaker**: stops calling a failing dependency for a while to avoid piling up requests.
- **Reconciliation**: comparing both sides later to find mismatches.

Jargon used above:
- **Dependency**: an external system your feature needs.
- **Stub / mock**: a fake version of the dependency used in testing, which can be told to fail on purpose.

## Why QA cares

- Happy-path integration tests prove almost nothing about production, where dependencies fail daily.
- Timeouts followed by retries are the classic source of duplicate claims and payments.
- Error messages for dependency failures are often missing or blame the user.

## Real-world example (fictional)

Fictional "MediClaim Demo" sends approved claims to a fictional insurer. The insurer takes 35 seconds; the app's timeout is 30. The app shows "Failed, please try again"; the clerk clicks again. The insurer had actually received the first request, so the claim is now submitted twice. Findings: no idempotency key, a misleading error message (the outcome was unknown, not failed), and no reconciliation report to catch the duplicate.

## Guided steps

1. List the external dependencies of one feature and what each is used for.
2. Ask developers how the dependency can be made to fail in test: a stub, a test switch, or a firewall rule.
3. For each dependency, test: unavailable, slow beyond the timeout, error response (`500`, `503`), malformed response.
4. After each, check: what did the user see, what was saved, can the action be repeated safely?
5. Check recovery: when the dependency comes back, does queued work complete exactly once?

## Practice

Design four test cases for "send claim to insurer": unavailable, timeout, `503` with a retry, and a response missing the claim reference. For each, write the expected user message and the expected data state on both sides.

## Common mistakes

- Only testing when the dependency is healthy.
- Showing "failed" when the true state is "unknown", which encourages duplicates.
- Not checking the other side's data after a failure.
- Treating a dependency outage as "not our defect" when our handling of it is the defect.

## Sample ticket or test case

**Test case (draft)**

| Field | Value |
|---|---|
| ID | TC-INT-015 |
| Requirement | Not provided (ask: behaviour on insurer timeout) |
| Scenario | Insurer responds after the timeout; clerk retries |
| Type | Integration / negative |
| Preconditions | Insurer stub set to respond in 35 s; app timeout 30 s |
| Steps | 1. Approve a claim. 2. Wait for the error. 3. Click retry. 4. Check the insurer stub's received claims. |
| Expected | Exactly one claim at the insurer; user told the outcome was unknown and is being checked |

## Recap

- Test unavailable, slow, error and malformed responses, not just success.
- Timeouts plus retries cause duplicates unless the operation is idempotent.
- Check what the user saw, what was saved on both sides, and how it recovers.
