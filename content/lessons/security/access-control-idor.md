---
key: security.access-control-idor
track: security
title: Access control and IDOR
level: intermediate
minutes: 20
prerequisites: [api.authentication-authorization]
reviewed_by: null
reviewed_on: null
---
## In plain words

**IDOR** (Insecure Direct Object Reference) is one of the most common serious defects in business apps. The app uses an ID in a URL or request, like `/claims/105`, and the user changes it to `/claims/106`. If the server returns claim 106 without checking that this user may see it, that is IDOR. It needs no hacking skill, which is why testers should check for it routinely, but only on systems you are authorised to test.

## Everyday analogy

Numbered lockers at a clinic, where the staff room door checks your badge but the lockers do not. Anyone allowed into the room can open locker 106 just by knowing the number. The door check (login) works; the locker check (per-object access) is missing.

## Technical definition

- **Access control**: the rules deciding who may do what to which object. Broken access control is ranked first in the OWASP Top 10 (2021).
- **IDOR**: a broken access control where the server trusts an object identifier supplied by the user without checking ownership or permission.
- **Horizontal** escalation: reaching another user's data at the same level (clerk A → clerk B's claims). **Vertical** escalation: doing a higher role's action (clerk → approve).

Jargon used above:
- **OWASP**: an open community that publishes widely used web security guidance.
- **Object identifier**: any ID that points to a record: claim number, member ID, file name.

## Why QA cares

- In healthcare apps, one IDOR can expose many patients' records. It is usually rated Critical.
- Sequential IDs (105, 106, 107) make IDOR trivial to exploit; random IDs only make it harder to guess, not safe.
- Functional testers find many IDORs simply by using two test accounts side by side.

## Real-world example (fictional)

In fictional "MediClaim Demo", clerk Ana (clinic A) opens her claim `/claims/2040`. She changes it to `/claims/2041`, a clinic B claim, and sees it. She tries `PATCH /claims/2041` with a new quantity, and it is saved. Two findings: horizontal read access, and horizontal write access. The write is worse: data can be changed, not only seen.

## Guided steps

Only do this on a test system you are authorised to test, with test accounts and fictional data.

1. Prepare two test accounts that should not see each other's data (two clinics or two members).
2. With account A, create or find an object. Copy its ID from the URL or the Network tab.
3. Log in as account B (another browser or a private window). Request A's object by ID: view, then edit, then delete.
4. Repeat for every place an ID appears: URLs, request bodies, file downloads, exports.
5. Also try as a lower role an action meant for a higher role (vertical).
6. Write each result in an access matrix: object, action, account, expected, actual.

In this app, **Practice → Eligibility API** lets you practise this safely with two clinic test tokens.

## Practice

List every place in a claims app where an ID is sent: think about URLs, form fields, hidden fields, file names and report filters. For each, write the request you would replay with a second account.

## Common mistakes

- Testing with one account only; IDOR needs two.
- Checking only the view; edit, delete and export are often less protected.
- Using real patient records or production systems to "prove" the defect. Never; use test data and authorised environments.
- Assuming random-looking IDs make it safe.

## Sample ticket or test case

**Defect (draft)**

| Field | Value |
|---|---|
| Title | Clinic A clerk can view and edit clinic B claims by changing the claim ID |
| Environment | UAT (fictional), test accounts clerk-a and clerk-b |
| Steps | 1. As clerk-a, open claim 2041 (clinic B) via `/claims/2041`. 2. Send `PATCH /claims/2041` with quantity 5. |
| Expected | `403` for both (fictional rule: clerks access their own clinic only) |
| Actual | `200`; claim shown, and the quantity change is saved |
| Severity | Critical: other clinics' patient data can be read and changed |

## Recap

- IDOR: the server trusts an ID without checking the user may access that object.
- Test with two accounts, for every action, everywhere an ID appears.
- Only on authorised test systems with test data.
