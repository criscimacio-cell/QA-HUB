// Navigation from docs/planning/06_UI_UX.md. `phase` marks sections not built yet;
// their pages say so and offer no controls (no fake features).
export interface Section {
  path: string
  label: string
  purpose: string
  phase?: number
}

export const SECTIONS: Section[] = [
  { path: '/', label: 'Dashboard', purpose: 'Status of the app and quick links.' },
  { path: '/academy', label: 'Academy', purpose: 'Lessons that teach QA step by step, in plain English.', phase: 3 },
  { path: '/practice', label: 'Practice', purpose: 'Hands-on labs with fictional data and known defects to find.', phase: 4 },
  { path: '/tickets', label: 'Tickets', purpose: 'Turn rough notes into clear defect tickets, tasks and comments.', phase: 2 },
  { path: '/test-cases', label: 'Test Cases', purpose: 'Draft test cases from requirements and flag unclear rules.', phase: 2 },
  { path: '/mentor', label: 'Mentor', purpose: 'Ask questions about a lesson and get explanations from the local AI.', phase: 3 },
  { path: '/toolbox', label: 'Toolbox', purpose: 'Everyday QA utilities such as JSON formatting and test data.', phase: 5 },
  { path: '/knowledge', label: 'Knowledge', purpose: 'Your notes and documents, searchable on this computer.', phase: 5 },
  { path: '/progress', label: 'Progress', purpose: 'Which lessons you have passed, based on quiz results.', phase: 3 },
  { path: '/settings', label: 'Settings', purpose: 'Theme, local AI and backups.' },
]
