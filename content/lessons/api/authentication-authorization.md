---
key: api.authentication-authorization
track: api
title: Authentication and authorization in APIs
level: intermediate
minutes: 20
prerequisites: [api.http-methods-status]
reviewed_by: null
reviewed_on: null
---
## In plain words

Two different questions protect an API. **Authentication**: who are you? **Authorization**: what are you allowed to do? Logging in answers the first. Every single request must still answer the second. Many serious defects are authorization gaps: a user who is correctly logged in can still see or change something that is not theirs.

## Everyday analogy

A hospital ID badge. Showing it at the entrance proves who you are (**authentication**). Whether the badge opens the pharmacy store room depends on your role (**authorization**). A nurse's badge that opens the store room is not a login problem; it is a permissions problem.

## Technical definition

- **Authentication (authN)**: verifying identity, e.g. username and password, then a **token** or session cookie sent with later requests.
- **Authorization (authZ)**: deciding per request whether this identity may perform this action on this resource, based on role, ownership or organisation.
- **Token**: a credential string, often sent as `Authorization: Bearer <token>`. A **JWT** is a token whose readable middle part lists claims such as user ID, role and expiry. Anyone can read a JWT; only the server can create a valid one.

Jargon used above:
- **Role**: a set of permissions, e.g. Clerk, Supervisor, Admin.
- **Resource**: the thing acted on, e.g. claim 105.
- **RBAC**: role-based access control: permissions come from roles.

## Why QA cares

- Screens hide buttons; APIs must refuse the action. Testing only the screen misses most authorization defects.
- Healthcare data is sensitive. One missing ownership check can expose every member's records.
- Expired, missing and tampered tokens must all be refused; each is a quick test.

## Real-world example (fictional)

In a fictional claims API, clinic A's clerk should only see clinic A claims. The tester uses clinic A's test token to request claim `C-2041`, which belongs to clinic B, and gets `200` with the member's name and medicines. Authentication worked (the token is valid). Authorization failed (no clinic check). Expected: `403`, or `404` if the contract hides existence.

## Guided steps

1. Write an access matrix: roles or organisations down the side, actions across the top, Allowed or Refused in each cell. Ask the business for missing cells.
2. Open **Practice → Eligibility API**. Note which test token belongs to which clinic.
3. For each cell, send the request with that role's token and compare the result with your matrix.
4. Repeat with no token and with a token with one character changed.
5. Paste a test token (never a real one) into **Toolbox → JWT decode** if your system uses JWTs, and read the role and expiry.

## Practice

Fill in an access matrix for three roles (Clerk, Supervisor, Auditor) and four actions (view claim, create claim, approve claim, delete claim), using your best guess. Mark every guess with "?". Which cells would you ask about first, and why?

## Common mistakes

- Testing only with an admin account, which can do everything, so nothing is ever refused.
- Checking that the button is hidden and stopping there.
- Mixing up 401 (no or bad credentials) and 403 (valid credentials, not allowed).
- Pasting real tokens into tickets, chats or online JWT decoders.

## Sample ticket or test case

**Defect (draft)**

| Field | Value |
|---|---|
| Title | Clinic A token can read clinic B claims |
| Request | `GET /claims/C-2041` with the clinic A test token |
| Expected | `403` (fictional contract: other clinics' claims are refused) |
| Actual | `200`, body includes the member's name and medicines |
| Impact | Any clinic can read any other clinic's claims |

## Recap

- Authentication = who you are; authorization = what you may do, checked on every request.
- Build an access matrix and test each cell through the API, not just the screen.
- Test missing, invalid and other-organisation tokens; never paste real ones.
