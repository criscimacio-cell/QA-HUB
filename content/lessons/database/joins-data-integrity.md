---
key: database.joins-data-integrity
track: database
title: Joins and data integrity checks
level: intermediate
minutes: 25
prerequisites: [database.sql-select-basics]
reviewed_by: null
reviewed_on: null
---
## In plain words

Data is split across tables: claims in one, patients in another, medicines in a third. A **join** puts them back together by a shared column, like `claims.patient_id` = `patients.id`. Joins are also the tester's best tool for **integrity checks**: finding claims that point to a patient who does not exist, or amounts that do not match price × quantity.

## Everyday analogy

Two registers at a clinic: one lists patients, one lists prescriptions with a patient number. To read "who got what", you look up each prescription's number in the patient register. A prescription whose number is in no register is an **orphan**: something went wrong when it was written.

## Technical definition

```sql
-- INNER JOIN: only rows that match in both tables
SELECT c.id, p.name, c.amount
FROM claims c
JOIN patients p ON p.id = c.patient_id;

-- LEFT JOIN: every claim, with patient columns NULL when there is no match
SELECT c.id, c.patient_id, p.name
FROM claims c
LEFT JOIN patients p ON p.id = c.patient_id
WHERE p.id IS NULL;            -- keeps only claims with no matching patient
```

Jargon used above:
- **Foreign key**: a column that should point to a row in another table, e.g. `claims.patient_id` → `patients.id`. The database may or may not enforce it.
- **Orphan row**: a row whose foreign key points to nothing.
- **Alias**: a short name for a table (`c`, `p`) to keep queries readable.
- **Integrity**: data is complete, consistent and follows the rules.

## Diagram

```
claims                       patients
id  patient_id  amount       id  name
101     1        50.00  -->   1  Test Patient Alpha
106     4        61.25  -->   4  Test Patient Delta
1xx     ?         ...   -->   ?  (no match: orphan)
```

## Why QA cares

- An INNER JOIN silently drops rows with no match, so a report can look correct while missing claims.
- Integrity defects are invisible on screens that only show one record at a time.
- Calculated fields that are stored (like `amount`) can drift from the rule that produced them.

## Real-world example (fictional)

In fictional "MediClaim Demo", the monthly report total is lower than the sum of all claims. The tester compares `SELECT COUNT(*) FROM claims` with the same count using `JOIN patients`. The joined count is smaller: some claims point to patients that were deleted. The report used an INNER JOIN and dropped them without warning. Two findings: orphan claims exist, and the report hides them.

## Guided steps

Open **Toolbox → SQL playground** (fictional data in a throwaway database). The sample data contains a few planted problems; find them yourself.

1. Count claims: `SELECT COUNT(*) FROM claims;`
2. Count claims joined to patients: `SELECT COUNT(*) FROM claims c JOIN patients p ON p.id = c.patient_id;` Do the counts match?
3. Use the LEFT JOIN query above to list claims with no matching patient.
4. Check stored amounts against the rule amount = quantity × unit price:
   `SELECT c.id, c.quantity, m.unit_price, c.amount, ROUND(c.quantity * m.unit_price, 2) AS expected FROM claims c JOIN medicines m ON m.code = c.medicine_code WHERE ROUND(c.quantity * m.unit_price, 2) <> c.amount;`
5. Write each finding as: rule, query, rows found.

## Practice

Write a query that lists claims whose `medicine_code` has no row in `medicines`. Then write one that finds patients with no claims at all. For each, say whether it is a defect or just a fact, and who would decide.

## Common mistakes

- Using INNER JOIN for a check that needs LEFT JOIN, so the broken rows vanish from the result.
- Comparing money with exact decimals that went through floating-point maths. Round both sides, or compare in cents.
- Joining on the wrong column and getting a huge result (every row matched with every row).
- Reporting "data is wrong" without the query that shows it.

## Sample ticket or test case

**Defect (draft)**

| Field | Value |
|---|---|
| Title | Claims exist for patient IDs that are not in the patients table |
| Environment | Test database (fictional) |
| Query | `SELECT c.id, c.patient_id FROM claims c LEFT JOIN patients p ON p.id = c.patient_id WHERE p.id IS NULL;` |
| Expected | No rows (every claim belongs to an existing patient) |
| Actual | Rows returned; IDs listed in the attachment (no personal data) |
| Impact | Reports that join to patients drop these claims silently |

## Recap

- INNER JOIN keeps matches only; LEFT JOIN keeps everything from the left table.
- LEFT JOIN ... WHERE right.id IS NULL finds orphans.
- Recalculate stored values from the rule and compare, rounding money.
