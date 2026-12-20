import type { KnowledgeKind } from './api'

/** Note types, with a starting outline for new notes. Headings are suggestions; delete what you do not need. */
export const KINDS: { kind: KnowledgeKind; label: string; template: string }[] = [
  {
    kind: 'business_rule',
    label: 'Business rule',
    template: `## Rule
(One rule in plain words. Quote the requirement if you can.)

## Source
(Requirement ID, document, or who confirmed it and when.)

## Applies to
(Module, screen, roles, plans.)

## Examples
- Allowed:
- Not allowed:

## Exceptions and open questions
`,
  },
  {
    kind: 'environment',
    label: 'Environment and access',
    template: `## Environment
(Name, URL, build or version.)

## How to get access
(Who grants it, which request form. Do not write passwords or tokens here.)

## Test accounts and roles
(Account names and roles only. Keep passwords in your password manager.)

## Known limits
(Integrations stubbed, data refresh schedule, time zone.)
`,
  },
  {
    kind: 'test_data',
    label: 'Test data',
    template: `## What this data is for

## Records
(Fictional or masked IDs only.)

| ID | Description | Use it to test |
| --- | --- | --- |
|  |  |  |

## How to reset or recreate it
`,
  },
  {
    kind: 'known_issue',
    label: 'Known issue / workaround',
    template: `## Symptom
(What you see.)

## Ticket
(ID and status.)

## Workaround

## Affects
(Environments, modules, data.)
`,
  },
  {
    kind: 'release_notes',
    label: 'Release notes',
    template: `## Release
(Version and date.)

## Changes
-

## What QA must re-test
-

## Known issues shipped with it
-
`,
  },
  {
    kind: 'how_to',
    label: 'How-to',
    template: `## Goal

## Steps
1.
2.
3.

## Check it worked
`,
  },
  { kind: 'checklist', label: 'Checklist', template: '- [ ] \n- [ ] \n- [ ] \n' },
  {
    kind: 'meeting',
    label: 'Meeting or decision',
    template: `## Date and people

## Decisions
-

## Action items
- [ ] (who, what, by when)
`,
  },
  { kind: 'other', label: 'Other', template: '' },
]

export const KIND_LABEL: Record<KnowledgeKind, string> = Object.fromEntries(
  KINDS.map((k) => [k.kind, k.label]),
) as Record<KnowledgeKind, string>

export const TEMPLATES = new Set(KINDS.map((k) => k.template).filter(Boolean))
