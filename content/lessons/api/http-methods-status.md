---
key: api.http-methods-status
track: api
title: HTTP methods and status codes
level: beginner
minutes: 20
prerequisites: [api.what-is-an-api]
reviewed_by: null
reviewed_on: null
---
## In plain words

Every API request says **what kind of action** it wants (the method), and every response says **how it went** (the status code). Learning the common methods and about ten status codes lets you read most API results at a glance and spot when an API answers with the wrong one.

## Everyday analogy

A pharmacy counter. You either **ask about** a medicine (GET), **hand in** a new prescription (POST), **replace** it (PUT), **correct** one line of it (PATCH), or **cancel** it (DELETE). The pharmacist's answer is the status: "here you go" (200), "done, here is your ticket number" (201), "your prescription is unreadable" (400), "show your ID first" (401), "you can't collect for this person" (403), "we have no record of that" (404), "our system is down" (500).

## Technical definition

**Methods:**
- `GET`: read. Must not change data.
- `POST`: create, or trigger an action.
- `PUT`: replace a whole resource.
- `PATCH`: change part of a resource.
- `DELETE`: remove.

**Status code groups:** `2xx` success, `3xx` redirect, `4xx` the client's request was wrong, `5xx` the server failed.

**Codes you will see most:**
- `200 OK`, `201 Created`, `204 No Content` (success, empty body).
- `400 Bad Request`: input is invalid. `422 Unprocessable`: well-formed but breaks a rule (used by some APIs).
- `401 Unauthorized`: not logged in or bad token (really "unauthenticated").
- `403 Forbidden`: logged in, but not allowed.
- `404 Not Found`, `405 Method Not Allowed`, `409 Conflict` (e.g. duplicate).
- `500 Internal Server Error`, `502`/`503`/`504`: server or gateway problems.

Jargon used above:
- **Idempotent**: doing it twice has the same effect as once. `GET`, `PUT`, `DELETE` should be; `POST` usually is not.

## Why QA cares

- A wrong status is a real defect: a `500` for bad input means the server crashed instead of validating.
- `200` with an error message in the body confuses every program that calls the API.
- Knowing idempotency tells you what to test on double-clicks and retries: a repeated `POST` may create two claims.

## Real-world example (fictional)

A fictional claims API. Its contract says: unknown claim → `404`, missing token → `401`, wrong date format → `400`. A tester requests claim `999999` and gets `500` with an internal error name in the body. Two defects: wrong status (500 instead of 404), and internal details leaked to the caller.

## Guided steps

1. Open **Practice → Eligibility API**.
2. Send a valid request with a token. Note the status.
3. Send the same request with no token. Note the status.
4. Send it for a member that does not exist. Compare the status with the contract in the lab.
5. Try a method other than `GET`. Note the status.
6. Any difference from the contract is a finding; record it in the lab.
7. For each, write: expected status (from the contract) vs actual.

## Practice

Without looking it up, write the status you would expect for each, then say what you would need to check in the contract:
- Creating a claim that already exists.
- Reading a claim belonging to another clinic.
- Sending a date "2026-02-30".
- The database is unreachable.

## Common mistakes

- Treating `200` as "passed" without reading the body.
- Treating every `4xx` as a defect. A `400` for bad input is the correct, expected answer.
- Mixing up `401` (who are you?) and `403` (I know who you are, and the answer is no).
- Deciding the "right" code yourself. The contract decides; if there is none, ask.

## Sample ticket or test case

**Defect (draft)**

| Field | Value |
|---|---|
| Title | Claims API returns 500 and an internal error for an unknown claim (contract: 404) |
| Request | `GET /claims/999999` with the clinic A test token |
| Expected | `404` `{"error":"not_found"}` (fictional contract) |
| Actual | `500` with an internal exception name in the body |
| Impact | Callers cannot tell "not found" from "server down"; internal details are exposed |

## Recap

- Method = the action; status = the outcome.
- 2xx success, 4xx the request was wrong, 5xx the server failed.
- Compare status and body with the contract; 200 is not proof of correctness.
