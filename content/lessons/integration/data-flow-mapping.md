---
key: integration.data-flow-mapping
track: integration
title: Data flow and field mapping between systems
level: intermediate
minutes: 20
prerequisites: [api.headers-json-payloads]
reviewed_by: null
reviewed_on: null
---
## In plain words

Real systems pass data to each other: the clinic system sends a claim to the insurer, the insurer sends back an approval, the billing system creates an invoice. Each hand-over renames, converts or drops fields. **Integration testing** follows one piece of data through every step and checks it arrives complete and correct. Most integration defects are mapping defects: the right data in the wrong field, format or unit.

## Everyday analogy

Passing a patient between departments with a handover sheet. Emergency writes "allergic to penicillin" in their notes; the ward's form has no allergy field, so it is left out. Every department did its job, and the patient is still at risk. The defect is in the handover.

## Technical definition

- **Data flow**: the path data takes across systems, files and queues.
- **Field mapping**: the documented rule for each field from source to target, including renaming, type changes, unit or format conversion, defaults and code translations.
- **Transformation**: any change applied on the way (e.g. date `2026-01-12` → `12/01/2026`, pesos → centavos, `approved` → `AP`).

Jargon used above:
- **Source / target**: the system sending / receiving.
- **Code list**: allowed values with meanings, e.g. status codes; each side may use different codes.
- **Truncation**: cutting text that is too long for the target field.

## Diagram

```
Clinic system           Interface            Insurer system
member_id  "M-0001" --> memberNo  "M0001"  (dash removed)
service_date 2026-01-12 --> svcDt "20260112"  (format)
amount 61.25 (pesos) --> amt 6125         (centavos)
status "approved" --> clmSts "AP"       (code list)
notes (500 chars) --> remarks (200 chars) (truncation risk!)
```

## Why QA cares

- Each system can pass its own tests while the hand-over corrupts data.
- Unit, format and code-list mistakes cause money errors that nobody sees until reconciliation.
- Mapping documents are often incomplete; testing exposes the missing rules early.

## Real-world example (fictional)

Fictional "MediClaim Demo" sends claims to a fictional insurer. The insurer pays a few claims the clinic had cancelled. Tracing one claim shows the clinic sends `status: "cancelled"`, a value added last month. The interface mapping only knows `approved`, `rejected` and `submitted`, so it falls back to its default, `"SB"` (submitted), and the insurer processes the claim. Neither system has a defect on its own; the mapping does.

## Guided steps

1. Get the mapping document, or write one from the two APIs if none exists.
2. Pick one record and follow it: capture what the source sent and what the target stored.
3. For every field, compare value, type, format and unit against the mapping.
4. Add edge cases per field: empty, maximum length, special characters (ñ, apostrophes), each code-list value, zero and negative amounts.
5. Check what happens to fields the target does not have: dropped, truncated or refused?

## Practice

Write mapping test cases for one field: claim `status` with source values `submitted`, `approved`, `rejected`, `cancelled` and target codes `SB`, `AP`, `RJ`, `CX`. Include the cases the mapping document probably forgot.

## Common mistakes

- Testing each system alone and assuming the hand-over works.
- Comparing only that a record arrived, not every field.
- Ignoring case, whitespace and unit differences.
- Not asking what the default is when a value is not in the code list.

## Sample ticket or test case

**Test case (draft)**

| Field | Value |
|---|---|
| ID | TC-INT-007 |
| Requirement | Interface mapping v1.3 §4 (fictional): status cancelled → CX |
| Scenario | A cancelled claim is sent to the insurer as cancelled |
| Type | Integration / mapping |
| Steps | 1. Submit a claim for a fictional member, then cancel it. 2. Inspect the outgoing insurer message. |
| Expected | `clmSts = "CX"`; insurer does not pay the claim |

## Recap

- Follow one record across every hand-over; compare field by field.
- Most integration defects are mapping: wrong field, format, unit, code or truncation.
- Ask what happens to unknown values and missing fields.
