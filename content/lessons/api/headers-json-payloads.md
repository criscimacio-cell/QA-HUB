---
key: api.headers-json-payloads
track: api
title: Headers, JSON bodies and API contracts
level: intermediate
minutes: 20
prerequisites: [api.http-methods-status]
reviewed_by: null
reviewed_on: null
---
## In plain words

A request and a response each have two parts besides the URL and status: **headers** (labels about the message, like the envelope of a letter) and a **body** (the letter itself, usually JSON). Most API test cases are about the body: are the right fields there, with the right types and values? Many defects hide in small details: a number sent as text, a missing field, a date in the wrong format.

## Everyday analogy

A parcel. The **headers** are the shipping label: who it is for, what is inside, whether it is fragile, proof of who sent it. The **body** is the contents. A perfect label on a box with the wrong item is still a wrong delivery.

## Technical definition

- **Headers**: name–value pairs. Common ones: `Content-Type` (format of the body, e.g. `application/json`), `Accept` (format the client wants back), `Authorization` (credentials), `Cache-Control`.
- **JSON**: a text format for data: objects `{ }` of `"name": value` pairs, arrays `[ ]`, strings in double quotes, numbers, `true`/`false`, `null`.
- **Schema / contract**: the documented shape of the body: field names, types, required or optional, allowed values, formats.

Jargon used above:
- **Field**: one name–value pair, e.g. `"quantity": 2`.
- **Type**: string, number, boolean, object, array or null. `"2"` (string) is not `2` (number).
- **Required / optional / nullable**: must be present / may be absent / may be `null`.

## Diagram

```
POST /claims
Content-Type: application/json          <- header: the body is JSON
Authorization: Bearer <test token>      <- header: credentials (never paste a real one)

{ "member_id": "M-0001", "medicine": "MED-002", "quantity": 7, "service_date": "2026-01-12" }   <- body
```

## Why QA cares

- Type and format defects break other systems even when the screen looks fine: a price sent as `"8.75"` instead of `8.75` may be ignored by a billing system.
- Missing required fields, extra unknown fields and `null` values are cheap to test and often unhandled.
- Headers carry security: a missing `Authorization` must be refused; a wrong `Content-Type` must not crash the server.

## Real-world example (fictional)

The fictional claims API contract says `quantity` is a required whole number from 1 to 30. A tester sends `"quantity": "7"` (text). The API saves it, and the nightly report adds it as text, so totals show `"7" + "3" = "73"`. The defect is in the API: it accepted the wrong type instead of returning `400`.

## Guided steps

1. Open **Toolbox → JSON format** and paste a JSON body. Fix any syntax error it reports.
2. For each field, write its type and whether it is required, from the contract.
3. For one field at a time, plan a test: missing, `null`, wrong type, empty string, too long, extra unknown field.
4. In **Toolbox → cURL to ticket**, paste a request copied from your browser's Network tab and check that the token is masked.
5. Compare the response body against the contract: every required field present, with the right type.

## Practice

Given the contract "`service_date`: required, string, format YYYY-MM-DD", list six bodies you would send to test this one field, and the status you expect for each. Which of them would you need to ask the business about?

## Common mistakes

- Only testing the "happy" body with every field correct.
- Changing several fields at once, so you cannot tell which one caused the failure.
- Comparing JSON by eye. Use a formatter or diff tool; field order usually does not matter, types do.
- Copying a request with its `Authorization` header into a ticket or chat.

## Sample ticket or test case

**Test case (draft)**

| Field | Value |
|---|---|
| ID | TC-API-014 |
| Requirement | Claims API contract §3 (fictional): quantity is a required integer 1–30 |
| Scenario | Quantity sent as text |
| Type | Negative / contract |
| Steps | `POST /claims` with a valid body except `"quantity": "7"` |
| Expected | `400` naming the field `quantity`; no claim saved |

## Recap

- Headers describe the message; the body carries the data.
- Test one field at a time: missing, null, wrong type, wrong format, out of range, extra field.
- The contract defines right; types matter as much as values.
