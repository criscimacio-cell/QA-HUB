---
key: web.cookies-sessions-storage
track: web
title: Cookies, sessions and browser storage
level: intermediate
minutes: 20
prerequisites: [web.devtools-console-network]
reviewed_by: null
reviewed_on: null
---
## In plain words

Web pages forget everything between requests. To remember that you are logged in, or what is in a half-filled form, the app stores small pieces of data: **cookies** (sent to the server with every request) and **browser storage** (kept in the browser for the page's own use). A **session** is the server remembering "this browser is logged in as clerk Ana" until it expires or you log out.

## Everyday analogy

A hospital visitor pass. At the entrance you prove who you are once and get a pass (the **session cookie**). You show the pass at every door instead of your ID each time. The pass expires at the end of visiting hours (**session timeout**), and the guard should take it back when you leave (**logout**).

## Technical definition

- **Cookie**: a name=value pair the server asks the browser to store, sent back automatically on later requests to the same site. Attributes: `Expires`/`Max-Age`, `HttpOnly` (JavaScript cannot read it), `Secure` (HTTPS only), `SameSite` (limits sending from other sites).
- **Session**: server-side state linked to a session ID, usually stored in a cookie.
- **localStorage**: data kept in the browser with no expiry, readable by the page's JavaScript, not sent automatically.
- **sessionStorage**: like localStorage but cleared when the tab closes.

Jargon used above:
- **Session ID**: a random string that identifies your session. Whoever has it is you, as far as the server knows.
- **Timeout**: how long an unused session lasts.

## Why QA cares

- Login, logout and timeout defects are common and serious: a session that survives logout lets the next person at a shared clinic PC act as you.
- Stale data in storage causes "works on my machine" defects: the bug disappears in a fresh browser.
- Security attributes are testable: you can see in DevTools whether the session cookie is `HttpOnly` and `Secure`.

## Real-world example (fictional)

In fictional "MediClaim Demo", a clerk logs out on a shared ward PC. The next person presses the browser **Back** button and sees the previous claim screen, then clicks **Submit** and it works. The tester checks DevTools → Application → Cookies: the session cookie was not removed, and the server still accepts it. Defect: logout does not end the session on the server.

## Guided steps

1. Open DevTools (F12) → **Application** tab (Firefox: **Storage**).
2. Look under **Cookies** for this site. Note each cookie's name, expiry, `HttpOnly`, `Secure` and `SameSite`.
3. Look under **Local storage** and **Session storage**. Note what the app keeps there.
4. In a test system: log in, copy nothing, log out, then press Back and try an action. Does the server accept it?
5. Write down the session timeout from the requirement, then test one minute before and one minute after it.

## Practice

Decide for each case whether it is a defect, and why:
- After logout, Back shows the old page but any action sends you to login.
- After logout, Back shows the old page and **Submit** works.
- The session cookie has no `HttpOnly` attribute.
- A test passes in a private window but fails in your normal browser.

## Common mistakes

- Pasting session cookie values into tickets. They are live credentials until they expire.
- Testing only that logout shows the login page, not that the server rejects the old session.
- Not clearing storage between test runs, then reporting a bug that came from old data.
- Treating a missing cookie attribute as Critical without checking what the cookie is for.

## Sample ticket or test case

**Test case (draft)**

| Field | Value |
|---|---|
| ID | TC-SES-003 |
| Requirement | Not provided (ask: session rules) |
| Scenario | Session ends on logout |
| Type | Security / negative |
| Preconditions | Test clerk logged in on a test environment |
| Steps | 1. Open a claim. 2. Log out. 3. Press Back. 4. Click Submit. |
| Expected | Redirect to login; server rejects the request (e.g. `401`); no claim saved |

## Recap

- Cookies go to the server automatically; storage stays in the browser.
- A session is the server remembering you; logout and timeout must end it on the server.
- Session values are secrets: never paste them in tickets.
