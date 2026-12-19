import { Route, Routes } from 'react-router'
import Layout from './layout/Layout'
import { SettingsProvider } from './lib/settings'
import DashboardPage from './pages/DashboardPage'
import NotFoundPage from './pages/NotFoundPage'
import PlannedPage from './pages/PlannedPage'
import SettingsPage from './pages/SettingsPage'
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
          <Route path="/tickets" element={<TicketsPage />} />
          <Route path="/tickets/templates" element={<TemplatesPage />} />
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
          <Route path="/test-cases" element={<TestCasesPage />} />
          <Route path="/test-cases/:id" element={<SuitePage />} />
          {SECTIONS.filter((s) => s.phase !== undefined).map((s) => (
            <Route key={s.path} path={s.path} element={<PlannedPage section={s} />} />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Layout>
    </SettingsProvider>
  )
}
