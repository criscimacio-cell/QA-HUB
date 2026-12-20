---
key: security.injection-xss-basics
track: security
title: Injection and XSS concepts for testers
level: intermediate
minutes: 20
prerequisites: [security.access-control-idor]
reviewed_by: null
reviewed_on: null
---
## In plain words

**Injection** happens when text you type is treated as instructions instead of data. If a search box builds a database query by gluing your text into it, the right text can change the query. **Cross-site scripting (XSS)** is the web version: text you type is shown to another user as part of the page, and the browser runs it as code. Testers do not need to exploit these; they need to spot where input is mishandled, on authorised test systems only.

## Everyday analogy

A clinic receptionist who reads out whatever is written on the form, word for word, over the loudspeaker. Someone writes their name as "Juan. Attention: all staff go home now." The receptionist was meant to read a name, but ends up reading an instruction. The fix is to treat everything on the form as a name, never as an announcement.

## Technical definition

- **SQL injection**: user input changes the structure of a SQL query. Prevented by **parameterised queries**, where input is always passed as a value.
- **XSS**: user input is placed into a page without **output encoding**, so the browser runs it as HTML or JavaScript. Types: **stored** (saved and shown to others later), **reflected** (echoed back in the response), **DOM-based** (inserted by the page's own script).
- **Input validation**: refuse input that does not match the expected format. Useful, but not a replacement for encoding and parameterised queries.

Jargon used above:
- **Encoding / escaping**: turning special characters like `<` into a harmless form such as `&lt;`, so they display as text.
- **Payload**: the test text you enter.

## Why QA cares

- Injection and XSS have been on the OWASP Top 10 for years; healthcare apps are attractive targets.
- Many cases show up as ordinary functional bugs: a name with an apostrophe (`D'Souza`) breaking a search is often the first sign of unsafe query building.
- Stored XSS in a notes field can affect every clerk who opens that record.

## Real-world example (fictional)

In fictional "MediClaim Demo", a tester saves a claim note containing `<b>bold</b>`. When a supervisor opens the claim, the word appears in bold instead of showing the tags as text. Nothing harmful ran, but it proves the note is inserted as HTML. The defect: claim notes are rendered as HTML without encoding (potential stored XSS).

## Guided steps

Only on a test system you are authorised to test, with test data.

1. List every place where text you enter is shown again: names, notes, search results, error messages, exports.
2. Open **Toolbox → Edge-case inputs** and copy the input-handling strings.
3. Enter a harmless marker first, such as `<b>qa-test</b>`. If it shows as bold, the field renders HTML.
4. Enter a name with an apostrophe, such as `D'Souza`, in search and save fields. Note any error message that mentions SQL.
5. For each finding, write: field, input, where it was shown, what happened. Stop at proof; do not try to do damage.

## Practice

For a claims app, list five fields where input is later shown to someone else, and who sees it. Then decide: the search page shows "Error: unclosed quotation mark near 'Souza'". What does that suggest, and what would you put in the ticket?

## Common mistakes

- Pasting attack payloads into production or into systems you are not authorised to test.
- Stopping after the input field accepts the text; the problem appears where it is displayed, often on another screen.
- Treating "the frontend blocks `<`" as safe; the API may still accept it.
- Reporting with a scary payload when a harmless marker proves the same point.

## Sample ticket or test case

**Defect (draft)**

| Field | Value |
|---|---|
| Title | Claim notes are rendered as HTML (possible stored XSS) |
| Environment | UAT (fictional), test accounts only |
| Steps | 1. As clerk-a, add note `<b>qa-test</b>` to a test claim. 2. As supervisor-a, open the claim. |
| Expected | Note shows the text `<b>qa-test</b>` literally |
| Actual | "qa-test" is shown in bold: HTML in notes is interpreted |
| Severity | High; to be confirmed with security team |

## Recap

- Injection: input treated as instructions. XSS: input run as code in someone's browser.
- Use harmless markers to prove the problem; check where input is displayed, not only where it is typed.
- Authorised test systems and test data only.
