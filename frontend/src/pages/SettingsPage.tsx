import { usePageTitle } from './PageTitle'

export default function SettingsPage() {
  usePageTitle('Settings')
  return <h1 className="text-2xl font-semibold">Settings</h1>
}
