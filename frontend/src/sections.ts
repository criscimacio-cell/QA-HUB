// Navigation from docs/planning/06_UI_UX.md. `phase` marks sections not built yet;
// their pages say so and offer no controls (no fake features).
export interface Section {
  path: string
  label: string
  purpose: string
  phase?: number
  /** Sidebar group heading shown above the first section of each group. */
  group?: 'Work' | 'Learn'
}

export const SECTIONS: Section[] = [
  { path: '/', label: 'Dashboard', purpose: 'Status of the app and quick links.' },
  { path: '/tickets', label: 'Tickets', purpose: 'Turn rough notes into clear defect tickets, tasks and comments.', group: 'Work' },
  { path: '/test-cases', label: 'Test Cases', purpose: 'Draft test cases from requirements and flag unclear rules.', group: 'Work' },
  { path: '/knowledge', label: 'Knowledge', purpose: 'Your notes and documents, searchable on this computer.', group: 'Work' },
  { path: '/toolbox', label: 'Toolbox', purpose: 'Everyday QA utilities such as JSON formatting and test data.', group: 'Work' },
  { path: '/academy', label: 'Academy', purpose: 'Lessons that teach QA step by step, in plain English.', group: 'Learn' },
  { path: '/practice', label: 'Practice', purpose: 'Hands-on labs with fictional data and known defects to find.', group: 'Learn' },
  { path: '/mentor', label: 'Mentor', purpose: 'Ask questions about a lesson and get explanations from the local AI.', group: 'Learn' },
  { path: '/progress', label: 'Progress', purpose: 'Which lessons you have passed, based on quiz results.', group: 'Learn' },
  { path: '/settings', label: 'Settings', purpose: 'Theme, local AI and backups.' },
]
