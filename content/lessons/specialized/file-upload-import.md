---
key: specialized.file-upload-import
track: specialized
title: Testing file uploads and CSV imports
level: intermediate
minutes: 20
prerequisites: [manual.boundary-values]
reviewed_by: null
reviewed_on: null
---
## In plain words

Uploads and imports let outside data into the system in bulk: a price list CSV, a scanned referral PDF, a member list from a partner. One bad file can change thousands of records at once, so these features need more than "upload a good file and see it work". Test the file itself (type, size, name), its content (rows, columns, values) and what happens when part of it is wrong.

## Everyday analogy

A pharmacy receiving a delivery with a packing list. You check the boxes are what was ordered (file type), not too big for the shelf (size), and that each line on the list matches what is inside (rows). If three lines are wrong, you need to know whether the whole delivery is refused or only those three, and the supplier needs to be told which ones.

## Technical definition

**File checks:** allowed types checked by content, not just extension; size limits; empty files; file names with spaces, accents or very long names; duplicate uploads.

**CSV content checks:**
- Header row present, in the expected order, with expected names.
- **Delimiter** (comma, semicolon) and **quoting** (values containing commas or line breaks must be quoted).
- **Encoding**: UTF-8 so `ñ` and `é` survive; a **BOM** (invisible marker at the start) may break the first column name.
- Values: types, formats (dates, decimals with `.` or `,`), required fields, duplicates, leading zeros (`0123` read as `123`).

**Partial failure policy:** all-or-nothing, or import good rows and report bad ones with row numbers.

Jargon used above:
- **Import**: reading file content into the system's data.
- **Validation report**: the list of rejected rows and reasons shown to the user.

## Why QA cares

- Spreadsheets silently change data: leading zeros dropped, long numbers shown in scientific notation, dates reformatted.
- A partially applied import with no report is hard to detect and harder to undo.
- Upload features are also a security surface: files must be checked by content and stored safely.

## Real-world example (fictional)

Fictional "MediClaim Demo" imports a monthly medicine price list. The pricing team edits it in a spreadsheet and saves it. Medicine code `0045` becomes `45`, and the price `1,250.00` is split across two columns because of the thousands separator. The import accepts the file, creates a new medicine `45`, and stores price `1`. No error is shown. Defects: no validation of codes and prices, and no report of what changed.

## Guided steps

1. Ask for the file specification: columns, types, formats, encoding, size limit and the partial-failure policy. Missing items are clarifications.
2. Build a small valid file and import it. Record exactly what was created or changed.
3. Use **Toolbox → CSV view** to inspect files and **Toolbox → Edge-case inputs** for awkward values.
4. Make one broken copy per problem: wrong header, missing column, extra column, empty file, wrong delimiter, value with a comma, `ñ` in a name, leading zero, duplicate row, very large file.
5. For each, check: was it refused or partly imported, and does the report say which row and why?

## Practice

Write ten test files (one line each describing the file) for importing a price list with columns `code,name,unit_price,valid_from`. Mark which you expect to be refused completely and which should import with row errors, and what you would ask if the spec is silent.

## Common mistakes

- Opening and re-saving test files in a spreadsheet, which changes the data you meant to test.
- Testing only file type by extension; rename a `.exe` to `.csv` and see what happens.
- Checking that the import "succeeded" without checking the data it produced.
- Using real member lists as test files.

## Sample ticket or test case

**Test case (draft)**

| Field | Value |
|---|---|
| ID | TC-IMP-004 |
| Requirement | Price list import spec v2 (fictional): code is text, leading zeros kept |
| Scenario | Code with leading zeros is imported unchanged |
| Type | Import / data |
| Steps | Import a UTF-8 CSV with one row: `0045,Sample Cetirizine 10mg,3.20,2026-02-01` |
| Expected | Medicine `0045` (not `45`) with price 3.20 from 2026-02-01; report "1 row imported" |

## Recap

- Test the file (type by content, size, name) and its content (headers, delimiter, encoding, values).
- Know the partial-failure policy, and check the report names rows and reasons.
- Build test files in a text editor; spreadsheets change data silently.
