import { Route, Routes } from 'react-router'
import Layout from './layout/Layout'
import { SettingsProvider } from './lib/settings'
import DashboardPage from './pages/DashboardPage'
import NotFoundPage from './pages/NotFoundPage'
import PlannedPage from './pages/PlannedPage'
import SettingsPage from './pages/SettingsPage'
import { SECTIONS } from './sections'

export default function App() {
  return (
    <SettingsProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          {SECTIONS.filter((s) => s.phase !== undefined).map((s) => (
            <Route key={s.path} path={s.path} element={<PlannedPage section={s} />} />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Layout>
    </SettingsProvider>
  )
}
