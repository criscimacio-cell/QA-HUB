---
key: api.what-is-an-api
track: api
title: What is an API?
level: beginner
minutes: 15
prerequisites: []
reviewed_by: null
reviewed_on: null
---
## In plain words

An API is how one program asks another program for something. You never see it on the screen. When the claims page shows a member's eligibility, the page did not look it up itself: it asked another system through an API, and that system answered.

## Everyday analogy

A restaurant waiter. You (the app on screen) do not walk into the kitchen (the server and database). You give your order to the waiter (the API) in a format the kitchen understands. The waiter brings back your food, or comes back and says "sorry, we're out of that". The menu is the **API contract**: it lists what you can order and what you will get back.

## Technical definition

An API (Application Programming Interface) is a defined set of requests a system accepts and responses it returns. A web API usually works over HTTP: the client sends a **request** (method, URL, headers, optional body) and the server returns a **response** (status code, headers, optional body).

Jargon used above:
- **Method**: the kind of action. `GET` = read, `POST` = create, `PUT`/`PATCH` = update, `DELETE` = remove.
- **Status code**: a three-digit number that summarises the result. `2xx` = success, `4xx` = the request was wrong, `5xx` = the server failed.
- **Body**: the data itself, often in JSON format.

## Diagram

```
[Claims page] --GET /members/M-0001/eligibility--> [Eligibility API] --> [Database]
[Claims page] <--200 OK { "eligible": true } ----- [Eligibility API] <-- [Database]
```

## Why QA cares

- Many defects live in the API, not the screen. The screen can look fine while the API returns wrong data.
- Testing the API directly is faster and more stable than clicking through screens.
- When you write a defect, saying "the API returned 500" instead of "page broken" tells developers where to look.

## Real-world example (fictional)

Fictional clinic system "MediClaim Demo". The API `GET /members/{id}/eligibility` returns whether member `M-0001` is covered on a date. A tester finds that for member `M-0002`, whose coverage ended yesterday, the API still says `"eligible": true`. The screen shows a green "Covered" badge. The bug is in the API logic, not the badge.

## Guided steps

1. Open the API lab (simulated; no real system is contacted).
2. Send `GET /members/M-0001/eligibility?date=2026-01-15`. Note the status code and body.
3. Send the same request for `M-9999` (an ID that does not exist). Note the status.
4. Send it with no `date` parameter. Note the status and error message.
5. Compare each result with the API contract shown in the lab. Write down any difference.

## Practice

Without hints, predict the status code for each case, then check in the lab:
- Valid member, valid date.
- Unknown member.
- Date in the wrong format (`15/01/2026`).
- Request without the login token.

Why the "right" answer depends on the contract: one API may return `404` for an unknown member, another `200` with an empty result. Neither is wrong by itself. It is a defect only if it differs from the documented contract or agreed business rule. If there is no contract, that is a **clarification**, not a defect.

## Common mistakes

- Reporting "API is wrong" without the request you sent. Always include method, URL, body and the response.
- Assuming `200 OK` means correct. The status can be 200 while the body has wrong data.
- Treating every `4xx` as a bug. A `400` for bad input is usually correct behaviour.
- Pasting real tokens or real member data into a ticket.

## Sample ticket or test case

**Test case (draft)**

| Field | Value |
|---|---|
| ID | TC-API-001 |
| Requirement | Not provided (fictional lab contract §2.1) |
| Scenario | Eligibility for member whose coverage ended |
| Type | Negative / business rule |
| Preconditions | Member M-0002 coverage end date = 2026-01-14 |
| Steps | Send `GET /members/M-0002/eligibility?date=2026-01-15` |
| Expected | `200`, body `"eligible": false` (per lab contract; confirm for real systems) |

## Recap

- An API is the waiter between programs; the contract is the menu.
- A request has a method, URL, headers and body; a response has a status code, headers and body.
- Test the API against its contract, not against your guess. No contract → raise a clarification.
