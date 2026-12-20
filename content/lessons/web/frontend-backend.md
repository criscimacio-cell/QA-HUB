---
key: web.frontend-backend
track: web
title: Frontend, backend and where a bug lives
level: beginner
minutes: 15
prerequisites: [api.what-is-an-api]
reviewed_by: null
reviewed_on: null
---
## In plain words

A web app has two halves. The **frontend** is what runs in your browser: the screens, buttons and checks on what you type. The **backend** runs on a server: it applies the business rules, saves data and answers the frontend's requests. Knowing which half a defect is in tells developers where to look and tells you what else to test.

## Everyday analogy

A bank. The **frontend** is the counter and the forms you fill in. The **backend** is the back office that checks your balance and moves the money. A teller can refuse a form with a missing signature (frontend check), but only the back office knows whether you actually have the money (backend rule).

## Technical definition

- **Frontend (client side)**: HTML, CSS and JavaScript that the browser downloads and runs. It renders pages, validates input for convenience and calls APIs.
- **Backend (server side)**: code on a server that exposes APIs, enforces business rules and security, and talks to the database.
- They communicate over HTTP, usually by sending and receiving JSON.

Jargon used above:
- **Render**: draw the page from data.
- **Client-side validation**: checks in the browser, e.g. "this field is required". It can be bypassed.
- **Server-side validation**: the same checks on the server. This is the one that protects the data.

## Diagram

```
Browser (frontend)                     Server (backend)              Database
[Claim form] --POST /claims {qty: 40}--> [Claims API: rule max 30] --> [claims table]
[Error shown] <--400 "max 30"---------- [Claims API]
```

## Why QA cares

- **Location**: if the API returns the wrong total, the bug is in the backend. If the API is right but the screen shows it wrong, the bug is in the frontend.
- **Security**: a rule enforced only in the frontend is not enforced. Anyone can send the request directly.
- **Better tickets**: "API returns 61.25, screen shows 6.125" is fixed faster than "total is wrong".

## Real-world example (fictional)

Fictional "MediClaim Demo" limits quantity to 30. The quantity box refuses 40, so the tester first thinks the rule works. They then send `POST /claims` with `quantity: 40` directly from the API lab and the server saves it. The defect is "no server-side check for maximum quantity". The frontend check only hid it.

## Guided steps

1. Open **Practice → Medicine claim** and try a quantity above the limit in the form.
2. Note what the screen says. That is the frontend's behaviour.
3. Open your browser's developer tools (F12), **Network** tab, and repeat. Click the request and read the response.
4. Decide: did the server refuse it, or only the screen?
5. Write one sentence saying which half the behaviour comes from, with the evidence.

## Practice

For each symptom, say frontend, backend, or "need more evidence", and what you would check:
- The total on screen differs from the total in the API response.
- The API response total is wrong.
- A button is hidden for a normal user, but the action works when the request is sent directly.

## Common mistakes

- Assuming the screen is the truth. Check the API response.
- Treating a frontend-only check as "validation done".
- Logging "backend bug" without the request and response that show it.
- Forgetting that some logic (formatting, rounding for display) really is in the frontend.

## Sample ticket or test case

**Defect (draft)**

| Field | Value |
|---|---|
| Title | Claims API accepts quantity above the maximum of 30 |
| Environment | UAT (fictional) |
| Steps | Send `POST /claims` with `quantity: 40` for member M-0001 |
| Expected | `400`, message "maximum quantity is 30" (rule CL-07, fictional) |
| Actual | `201`, claim saved with quantity 40 |
| Note | The form blocks 40, so the gap only shows when calling the API |

## Recap

- Frontend: the browser side. Backend: the server side with the rules and data.
- Compare screen and API response to find which half is wrong.
- A rule checked only in the frontend is not enforced.
