---
key: web.accessibility-basics
track: web
title: Accessibility testing basics
level: beginner
minutes: 20
prerequisites: [web.frontend-backend]
reviewed_by: null
reviewed_on: null
---
## In plain words

Accessibility (often written **a11y**) means people can use the app whatever their abilities: people who use only a keyboard, who use a screen reader, who see poorly or cannot tell some colours apart, or who zoom the page. Many accessibility defects can be found in minutes with a keyboard and your eyes, before any tool.

## Everyday analogy

A clinic entrance. Stairs work for most visitors, but a ramp, a handrail and clear signs let everyone in, including the visitor with a pram or a sprained ankle. Accessibility is the ramp; it helps far more people than the ones it was built for.

## Technical definition

**WCAG** (Web Content Accessibility Guidelines) is the common standard. Levels A, AA and AAA; most organisations aim for AA. Its four principles: content must be **Perceivable, Operable, Understandable and Robust**.

Jargon used above:
- **Screen reader**: software that reads the page aloud, e.g. NVDA (Windows, free), VoiceOver (Mac), Orca (Linux).
- **Focus**: which element receives the keyboard. It must be visible.
- **Accessible name**: what a screen reader announces for a control, from its label or text.
- **Contrast ratio**: how different text colour is from the background. AA asks for at least 4.5:1 for normal text.

## Why QA cares

- Many organisations have legal or contract duties to meet WCAG AA. Check what applies to yours.
- Clinic staff often work fast with the keyboard; a form that traps focus slows every claim.
- Accessibility defects found early are cheap. After release, they are often rebuilt screens.

## Real-world example (fictional)

In fictional "MediClaim Demo", the tester unplugs the mouse. Tab moves through the claim form, but the **Add medicine** button is never reached, and the error "Quantity required" appears only as a red border with no text. Two defects: a control not reachable by keyboard, and an error shown by colour alone.

## Guided steps

1. Open any page in this app. Put the mouse away.
2. Press **Tab** repeatedly. Can you see where focus is every time? Can you reach every button and link?
3. Use **Enter** and **Space** to press buttons and tick boxes. Use **Esc** to close dialogs.
4. Zoom the browser to 200% (Ctrl and +). Is anything cut off or overlapping?
5. Look at each error message: is it written in words, not only shown with colour?
6. Optional: turn on a screen reader and listen to one form. Does every field say what it is?

## Practice

List three accessibility checks you could add to every test case for a new form without any special tool. Then decide: a placeholder text "Enter quantity" inside an empty box, with no label. Is that enough for a screen reader user? Why not?

## Common mistakes

- Only running an automatic checker. Tools catch only part of the issues (they cannot judge whether a label makes sense); keyboard and screen reader checks find the rest.
- Reporting "not accessible" without saying which element, which check and what happened.
- Treating accessibility as a final-week task.
- Using colour words in steps ("click the green button"), which also excludes colour-blind testers.

## Sample ticket or test case

**Defect (draft)**

| Field | Value |
|---|---|
| Title | Add medicine button cannot be reached with the keyboard |
| Steps | 1. Open a new claim. 2. Press Tab from the member field until focus returns to the top. |
| Expected | Focus reaches Add medicine; Enter activates it (WCAG 2.1.1 Keyboard) |
| Actual | Focus skips the button; it can only be clicked with a mouse |
| Impact | Keyboard-only users cannot add medicines to a claim |

## Recap

- Test with the keyboard first: reach everything, see focus, use Enter, Space and Esc.
- Errors and states need words, not only colour.
- Name the element, the check and the WCAG rule in the defect.
