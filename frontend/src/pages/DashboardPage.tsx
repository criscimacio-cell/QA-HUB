import { usePageTitle } from './PageTitle'

export default function DashboardPage() {
  usePageTitle('Dashboard')
  return <h1 className="text-2xl font-semibold">Dashboard</h1>
}
