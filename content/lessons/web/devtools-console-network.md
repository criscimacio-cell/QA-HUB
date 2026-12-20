---
key: web.devtools-console-network
track: web
title: "Browser DevTools for testers: Console and Network"
level: beginner
minutes: 20
prerequisites: [web.frontend-backend]
reviewed_by: null
reviewed_on: null
---
## In plain words

Every desktop browser has built-in developer tools (DevTools). Two tabs matter most for a tester. **Console** shows errors the page hit while running. **Network** lists every request the page sent and what came back. Together they turn "the page didn't work" into evidence a developer can act on.

## Everyday analogy

A car dashboard and a delivery log. The **Console** is the warning lights: something went wrong under the hood. The **Network** tab is the delivery log: every parcel sent, to where, and what came back, including the ones that were returned.

## Technical definition

- **DevTools**: browser tools opened with F12 (or Ctrl+Shift+I; Cmd+Option+I on Mac).
- **Console**: shows JavaScript errors, warnings and log messages for the current page.
- **Network**: records HTTP requests with method, URL, status, timing, request headers and body, and response headers and body.

Jargon used above:
- **Status**: the three-digit result code, e.g. `200`, `404`, `500`.
- **Preserve log**: a Network option that keeps the list when the page reloads or navigates. Turn it on before reproducing a defect that redirects.
- **HAR file**: a saved export of the Network list. It contains cookies and tokens, so treat it as a secret.

## Why QA cares

- A red Console error during your steps often explains a broken button before you even guess.
- The Network tab shows whether the problem is the request the page sent, or the answer the server gave.
- A failed request with its status and response body is one of the most useful things you can attach to a defect.

## Real-world example (fictional)

In fictional "MediClaim Demo", clicking **Submit claim** does nothing. The tester opens DevTools: the Network tab shows `POST /claims` returned `500` with body `{"error": "internal"}`, and the Console shows `Uncaught TypeError: cannot read properties of undefined`. The defect report now says: the server failed with 500, and the page did not show any error to the user. That is two defects, not one.

## Guided steps

1. In this app, open **Practice → Login form**. Press F12 and open the **Network** tab.
2. Tick **Preserve log**. Try a wrong login.
3. Click the request in the list. Read **Headers** (method, URL, status) and **Response**.
4. Open the **Console** tab. Note any red errors. An empty console is also a result.
5. Write what you saw as: request → status → response → what the page showed.

## Practice

You see a request with status `200` but the screen shows "Something went wrong". Which tab and which part of the request would you read next, and what would you look for? Then: list two things you must remove before attaching a screenshot of the Network tab to a ticket.

## Common mistakes

- Opening DevTools after the problem happened; the request is not in the list. Open it first, then reproduce.
- Forgetting **Preserve log**, so a redirect wipes the evidence.
- Attaching a HAR file or a screenshot that shows the `Authorization` header or cookies.
- Treating every Console warning as a defect. Read it; many are harmless.

## Sample ticket or test case

**Defect (draft)**

| Field | Value |
|---|---|
| Title | Submit claim does nothing; API returns 500 and no error is shown |
| Steps | 1. Open M-0001. 2. Add one medicine. 3. Click Submit claim. |
| Expected | Claim saved, or a clear error message |
| Actual | Nothing visible happens. Network: `POST /claims` → `500` `{"error":"internal"}`. Console: `TypeError` at submit |
| Evidence | Screenshot of Network row and response, tokens and cookies removed |

## Recap

- Console = what broke in the page. Network = what was sent and what came back.
- Open DevTools before reproducing, and turn on Preserve log.
- HAR files and header screenshots contain secrets; clean them first.
