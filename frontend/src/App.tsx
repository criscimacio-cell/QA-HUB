import { Route, Routes } from 'react-router'
import Layout from './layout/Layout'
import AcademyPage from './pages/academy/AcademyPage'
import DictionaryPage from './pages/academy/DictionaryPage'
import LessonPage from './pages/academy/LessonPage'
import MentorPage from './pages/academy/MentorPage'
import ProgressPage from './pages/academy/ProgressPage'
import AutomationLabPage from './pages/practice/AutomationLabPage'
import LabPage from './pages/practice/LabPage'
import LabSessionPage from './pages/practice/LabSessionPage'
import PracticePage from './pages/practice/PracticePage'
import { SettingsProvider } from './lib/settings'
import DashboardPage from './pages/DashboardPage'
import NotFoundPage from './pages/NotFoundPage'
import PlannedPage from './pages/PlannedPage'
import SettingsPage from './pages/SettingsPage'
import SearchPage from './pages/SearchPage'
import KnowledgeItemPage from './pages/knowledge/KnowledgeItemPage'
import KnowledgePage from './pages/knowledge/KnowledgePage'
import ReferencePage from './pages/knowledge/ReferencePage'
import ToolboxPage from './pages/toolbox/ToolboxPage'
import SuitePage from './pages/testcases/SuitePage'
import TestCasesPage from './pages/testcases/TestCasesPage'
import TemplatesPage from './pages/tickets/TemplatesPage'
import TicketDetailPage from './pages/tickets/TicketDetailPage'
import TicketsPage from './pages/tickets/TicketsPage'
import { SECTIONS } from './sections'

export default function App() {
  return (
    <SettingsProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/academy" element={<AcademyPage />} />
          <Route path="/academy/dictionary" element={<DictionaryPage />} />
          <Route path="/academy/:key" element={<LessonPage />} />
          <Route path="/mentor" element={<MentorPage />} />
          <Route path="/practice" element={<PracticePage />} />
          <Route path="/practice/automation" element={<AutomationLabPage />} />
          <Route path="/practice/:key" element={<LabPage />} />
          <Route path="/practice/session/:id" element={<LabSessionPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/tickets" element={<TicketsPage />} />
          <Route path="/tickets/templates" element={<TemplatesPage />} />
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
          <Route path="/test-cases" element={<TestCasesPage />} />
          <Route path="/test-cases/:id" element={<SuitePage />} />
          <Route path="/toolbox" element={<ToolboxPage />} />
          <Route path="/knowledge" element={<KnowledgePage />} />
          <Route path="/knowledge/reference/:key" element={<ReferencePage />} />
          <Route path="/knowledge/:id" element={<KnowledgeItemPage />} />
          <Route path="/search" element={<SearchPage />} />
          {SECTIONS.filter((s) => s.phase !== undefined).map((s) => (
            <Route key={s.path} path={s.path} element={<PlannedPage section={s} />} />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Layout>
    </SettingsProvider>
  )
}
