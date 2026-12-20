---
key: automation.locators-assertions
track: automation
title: Locators and assertions in UI tests
level: intermediate
minutes: 25
prerequisites: [automation.when-to-automate, web.accessibility-basics]
reviewed_by: null
reviewed_on: null
---
## In plain words

A UI test does two things over and over: **find** something on the page (a locator) and **check** something about it (an assertion). Most broken UI tests break because of bad locators: they find elements by position or by generated class names that change with every release. Locating elements the way a user sees them (by role and visible name) makes tests stable and, as a bonus, checks accessibility.

## Everyday analogy

Giving directions in a hospital. "The third door on the left after the second turn" breaks as soon as a door is added. "The door labelled Pharmacy" keeps working when the corridor changes. Locators are directions; assertions are checking you arrived at the right room.

## Technical definition

**Locators** in order of preference (wording from Playwright; Selenium has equivalents):
1. **By role and accessible name**: `getByRole('button', { name: 'Submit claim' })`.
2. **By label**: `getByLabel('Quantity')`.
3. **By visible text**: `getByText('Claim saved')`.
4. **By test ID** agreed with developers: `getByTestId('claim-total')`.
5. Avoid: long CSS/XPath paths like `div > div:nth-child(3) > span`, and generated class names.

**Assertions** state what must be true, and good tools wait for it:
- `await expect(page.getByText('Claim saved')).toBeVisible()`
- `await expect(page.getByLabel('Total')).toHaveValue('61.25')`

Jargon used above:
- **DOM**: the browser's tree of page elements.
- **Auto-waiting**: the tool retries until the element is ready or a timeout, instead of fixed `sleep` calls.

## Diagram

```python
# Python + Playwright, fictional claim form
page.get_by_label("Member ID").fill("M-0001")          # locate by label, act
page.get_by_label("Quantity").fill("7")
page.get_by_role("button", name="Submit claim").click() # locate by role + name
expect(page.get_by_role("status")).to_have_text("Claim saved")   # assert
expect(page.get_by_label("Total")).to_have_value("61.25")
```

## Why QA cares

- Stable locators cut maintenance, which decides whether automation survives.
- If a test cannot find a button by role and name, a screen reader user probably cannot either: that is a defect worth reporting.
- Weak assertions ("page loaded") let tests pass while the feature is broken.

## Real-world example (fictional)

A fictional "MediClaim Demo" test clicks `//div[3]/button[2]`. A developer adds a "Save draft" button, and the test now clicks it instead of "Submit", then passes because it only asserts that no error appeared. After rewriting it to `get_by_role("button", name="Submit claim")` and asserting the claim status "Submitted", the test is stable and actually checks the outcome.

## Guided steps

1. Open any page in this app and press F12. In the **Elements** tab, pick a button and note its text and any label.
2. Ask yourself: how would a user describe this element? That is your locator.
3. For a form you know, write the locators for each field using labels.
4. For one action, write the outcome a user would check. That is your assertion: specific, visible, and about the result, not the click.
5. If a control has no label or name, log it as an accessibility defect as well as a testability issue.

## Practice

Rewrite these locators in a user-facing way and say why: (1) `#btn-1234`; (2) `.css-x7f2k9`; (3) `//table/tr[5]/td[2]`. Then improve this assertion: "after clicking Submit, check there is no error".

## Common mistakes

- Fixed waits (`sleep(5)`) instead of assertions that wait for a condition.
- Asserting only that no error appeared.
- Locating by position or generated classes.
- Many assertions on unrelated things in one test, so a failure does not say what broke.

## Sample ticket or test case

**Automated check (draft)**

| Field | Value |
|---|---|
| Test | Submit a claim for one medicine |
| Locators | Label "Member ID", label "Quantity", button "Submit claim" |
| Assertions | Status text "Claim saved"; Total = 61.25 (fictional price 8.75 × 7) |
| Data | Fictional member M-0001, medicine MED-002 |
| Not checked here | Layout and wording (manual) |

## Recap

- Find elements the way users see them: role and name, label, text, then test ID.
- Assert the outcome, specifically; let the tool wait for it.
- An element you cannot locate by name is often an accessibility defect.
