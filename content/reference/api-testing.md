---
key: api-testing
title: API testing checklist
summary: Requests, responses, errors and security basics for one endpoint.
group: Checklists
reviewed_by: null
---
For one endpoint at a time. Write the request you sent and the response you got into the ticket; the Toolbox's cURL tool hides tokens for you.

## Happy path
- [ ] Correct status code (for example 200 for a read, 201 for a create, 204 for a delete with no body).
- [ ] Response body matches the agreed contract: field names, types, required fields present.
- [ ] Values are correct, not only present (dates, amounts, IDs, status values).
- [ ] The change is really saved: read it back with a second request.

## Input validation
- [ ] Each required field missing, one at a time.
- [ ] Wrong types (text in a number field, a number where a list is expected).
- [ ] Boundaries: minimum, maximum, one below and one above (Toolbox: Boundary values).
- [ ] Empty string, only spaces, very long text, special characters (Toolbox: Edge-case inputs).
- [ ] Unknown extra fields: rejected or ignored, as the contract says.
- [ ] Error responses say what is wrong without exposing internals (stack traces, SQL, server paths).

## Identity and access
- [ ] No token / expired token gives 401.
- [ ] A valid token for a user without permission gives 403.
- [ ] One user cannot read or change another user's record by changing the ID in the URL.

## Behaviour
- [ ] Sending the same create twice: is a duplicate created? Should it be?
- [ ] Not found gives 404, not 500.
- [ ] Lists: paging, sorting, filters, and an empty result.
- [ ] Time-dependent rules use the right date (request date vs service date vs server time).

## Non-functional basics
- [ ] Response time is reasonable for normal data; note the numbers.
- [ ] No secrets or personal data in URLs (they end up in logs).
