import { useEffect, useId, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import Button from '../components/Button'
import Card from '../components/Card'
import { api, ApiError, type Accent, type Backup, type Theme, type VerifyResult } from '../lib/api'
import { formatBytes, formatDate } from '../lib/format'
import { useSettings } from '../lib/settings'
import { usePageTitle } from './PageTitle'
import Loading from '../components/Loading'

const THEMES: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Same as my computer' },
]
// Swatches show each accent's light and dark shade; the names say what to expect.
const ACCENTS: { value: Accent; label: string; hint: string; light: string; dark: string }[] = [
  { value: 'crimson', label: 'Crimson', hint: 'Default (design system). Close to the red of errors and defects.', light: '#95002a', dark: '#ffb2b7' },
  { value: 'plum', label: 'Plum', hint: 'No status uses purple.', light: '#5b3a6e', dark: '#c7a9d8' },
  { value: 'indigo', label: 'Indigo', hint: 'Close to the blue of info messages.', light: '#3730a3', dark: '#aab0ec' },
  { value: 'petrol', label: 'Petrol', hint: 'Blue-green.', light: '#1f5c70', dark: '#8cc4d3' },
  { value: 'graphite', label: 'Graphite', hint: 'No colour: links are harder to spot.', light: '#2e3440', dark: '#b6bdc9' },
  { value: 'green', label: 'Green', hint: 'The earlier look; close to the green of passed results.', light: '#22573d', dark: '#84b996' },
]
const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/

export default function SettingsPage() {
  usePageTitle('Settings')
  const { settings, loadError, reload } = useSettings()
  const { hash } = useLocation()

  useEffect(() => {
    if (hash === '#backups') document.getElementById('backups')?.scrollIntoView?.()
  }, [hash])

  return (
    <div className="max-w-3xl space-y-6">
      <h1>Settings</h1>
      {loadError && (
        <div role="alert" className="space-y-2 text-red-800 dark:text-red-200">
          <p>Settings could not be loaded: {loadError.message}</p>
          <Button onClick={() => void reload()}>Try again</Button>
        </div>
      )}
      {!settings && !loadError && <Loading label="Loading settings…" />}
      {settings && (
        <>
          <ThemeCard />
          <AiCard />
        </>
      )}
      <BackupsCard />
    </div>
  )
}

function ThemeCard() {
  const { settings, update } = useSettings()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  // Shows the choice at once; the server answer confirms it or the choice is undone.
  const [selected, setSelected] = useState<Theme | null>(null)
  const [accentPick, setAccentPick] = useState<Accent | null>(null)
  if (!settings) return null
  const current = selected ?? settings.theme
  const accent = accentPick ?? settings.accent ?? 'crimson'

  async function chooseAccent(next: Accent) {
    const previous = accent
    setAccentPick(next)
    setMessage('')
    setError('')
    try {
      await update({ accent: next })
      setMessage('Accent colour saved.')
    } catch (e) {
      setAccentPick(previous)
      setError(`Accent colour not saved: ${(e as ApiError).message}`)
    }
  }

  async function choose(theme: Theme) {
    const previous = current
    setSelected(theme)
    setMessage('')
    setError('')
    try {
      await update({ theme })
      setMessage('Theme saved.')
    } catch (e) {
      setSelected(previous)
      setError(`Theme not saved: ${(e as ApiError).message}`)
    }
  }

  return (
    <Card title="Appearance">
      <fieldset>
        <legend className="mb-2 font-medium">Theme</legend>
        <div className="space-y-2">
          {THEMES.map((t) => (
            <label key={t.value} className="flex items-center gap-2">
              <input
                type="radio"
                name="theme"
                value={t.value}
                checked={current === t.value}
                onChange={() => void choose(t.value)}
              />
              {t.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-5">
        <legend className="mb-1 font-medium">Accent colour</legend>
        <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">
          Used for links, focus and the selected menu item. Passed, failed and warning results keep their own colours.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {ACCENTS.map((a) => (
            <label
              key={a.value}
              className={
                'flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 transition-colors duration-150 ' +
                (accent === a.value
                  ? 'border-slate-900 bg-white dark:border-slate-100 dark:bg-slate-900'
                  : 'border-slate-300 hover:border-slate-500 dark:border-slate-700 dark:hover:border-slate-500')
              }
            >
              <input
                type="radio"
                name="accent"
                value={a.value}
                checked={accent === a.value}
                onChange={() => void chooseAccent(a.value)}
                className="mt-1"
              />
              <span aria-hidden="true" className="mt-0.5 flex shrink-0 overflow-hidden rounded ring-1 ring-slate-300 dark:ring-slate-700">
                <span className="h-5 w-4" style={{ background: a.light }} />
                <span className="h-5 w-4" style={{ background: a.dark }} />
              </span>
              <span>
                <span className="block text-sm font-medium">{a.label}</span>
                <span className="block text-xs text-slate-600 dark:text-slate-300">{a.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p role="status" className="mt-2 text-sm">
        {message}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-800 dark:text-red-200">
          {error}
        </p>
      )}
    </Card>
  )
}

function AiCard() {
  const { settings, update } = useSettings()
  const [enabled, setEnabled] = useState(settings?.ai_enabled ?? true)
  const [model, setModel] = useState(settings?.ai_model ?? '')
  const [timeout, setTimeoutValue] = useState(String(settings?.ai_timeout_s ?? 60))
  const [vision, setVision] = useState(settings?.ai_vision_model ?? 'qwen3-vl:2b')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const ids = { model: useId(), timeout: useId(), vision: useId() }

  function validate(): Record<string, string> {
    const e: Record<string, string> = {}
    if (!MODEL_PATTERN.test(model.trim())) {
      e.ai_model = 'Use the model name exactly as `ollama list` shows it, for example qwen3:4b-instruct-2507-q4_K_M.'
    }
    if (!MODEL_PATTERN.test(vision.trim())) e.ai_vision_model = 'Use the model name exactly as `ollama list` shows it.'
    const n = Number(timeout)
    if (!Number.isInteger(n) || n < 5 || n > 300) e.ai_timeout_s = 'Enter a whole number from 5 to 300.'
    return e
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setMessage('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      await update({ ai_enabled: enabled, ai_model: model.trim(), ai_timeout_s: Number(timeout), ai_vision_model: vision.trim() })
      setMessage('AI settings saved.')
    } catch (err) {
      const apiErr = err as ApiError
      const fieldErrors: Record<string, string> = {}
      for (const d of apiErr.details ?? []) if (d.field) fieldErrors[d.field] = d.issue
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: apiErr.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Local AI">
      <form noValidate onSubmit={(e) => void submit(e)} className="space-y-4">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Use local AI (Ollama on this computer). When off, only template features are used.
        </label>
        <div>
          <label htmlFor={ids.model} className="block font-medium">
            Model name
          </label>
          <input
            id={ids.model}
            value={model}
            onChange={(e) => setModel(e.target.value)}
            aria-invalid={!!errors.ai_model}
            aria-describedby={errors.ai_model ? `${ids.model}-err` : undefined}
            className="mt-1 w-full rounded border border-slate-400 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-950"
          />
          {errors.ai_model && (
            <p id={`${ids.model}-err`} className="mt-1 text-sm text-red-800 dark:text-red-200">
              {errors.ai_model}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={ids.vision} className="block font-medium">
            Screenshot model (vision)
          </label>
          <input
            id={ids.vision}
            value={vision}
            onChange={(e) => setVision(e.target.value)}
            aria-invalid={!!errors.ai_vision_model}
            aria-describedby={`${ids.vision}-help${errors.ai_vision_model ? ` ${ids.vision}-err` : ''}`}
            className="mt-1 w-full rounded border border-slate-400 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-950"
          />
          <p id={`${ids.vision}-help`} className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Used only when you ask the AI to describe a screenshot attached to a ticket.
          </p>
          {errors.ai_vision_model && (
            <p id={`${ids.vision}-err`} className="mt-1 text-sm text-red-800 dark:text-red-200">
              {errors.ai_vision_model}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={ids.timeout} className="block font-medium">
            AI timeout (seconds)
          </label>
          <input
            id={ids.timeout}
            type="number"
            inputMode="numeric"
            min={5}
            max={300}
            value={timeout}
            onChange={(e) => setTimeoutValue(e.target.value)}
            aria-invalid={!!errors.ai_timeout_s}
            aria-describedby={errors.ai_timeout_s ? `${ids.timeout}-err` : undefined}
            className="mt-1 w-32 rounded border border-slate-400 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-950"
          />
          {errors.ai_timeout_s && (
            <p id={`${ids.timeout}-err`} className="mt-1 text-sm text-red-800 dark:text-red-200">
              {errors.ai_timeout_s}
            </p>
          )}
        </div>
        {errors.form && (
          <p role="alert" className="text-sm text-red-800 dark:text-red-200">
            {errors.form}
          </p>
        )}
        <div className="flex items-center gap-3">
          <Button type="submit" loading={saving}>
            {saving ? 'Saving…' : 'Save AI settings'}
          </Button>
          <p role="status" className="text-sm">
            {message}
          </p>
        </div>
      </form>
    </Card>
  )
}

function BackupsCard() {
  const [items, setItems] = useState<Backup[] | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<Record<string, VerifyResult | string>>({})

  async function load() {
    try {
      setItems((await api.listBackups()).items)
      setError('')
    } catch (e) {
      setError((e as ApiError).message)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function create() {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const b = await api.createBackup()
      setMessage(`Backup created: ${b.name}`)
      await load()
    } catch (e) {
      setError(`Backup failed: ${(e as ApiError).message}`)
    } finally {
      setBusy(false)
    }
  }

  async function restore(name: string) {
    const ok = window.confirm(
      `Restore ${name}?\n\nThis replaces ALL current tickets, test cases, notes and settings with the backup's copy. ` +
        'Your current data is kept as qa_companion.db.pre-restore in the data folder.',
    )
    if (!ok) return
    setError('')
    setMessage('Restoring…')
    try {
      const r = await api.restoreBackup(name)
      setMessage(r.message + ' Reloading…')
      setTimeout(() => window.location.reload(), 1500)
    } catch (err) {
      setMessage('')
      setError((err as ApiError).message)
    }
  }

  async function upload(file: File | undefined) {
    if (!file) return
    setError('')
    try {
      const b = await api.uploadBackup(file)
      setMessage(`Added as ${b.name}. It passed the backup checks.`)
      await load()
    } catch (err) {
      const e = err as ApiError
      const reasons = e.details.map((d) => d.issue).filter(Boolean)
      setError(reasons.length ? `${e.message} ${reasons.join('; ')}.` : e.message)
    }
  }

  async function verify(name: string) {
    setResults((r) => ({ ...r, [name]: 'Checking…' }))
    try {
      const result = await api.verifyBackup(name)
      setResults((r) => ({ ...r, [name]: result }))
    } catch (e) {
      setResults((r) => ({ ...r, [name]: `Not valid: ${(e as ApiError).message}` }))
    }
  }

  return (
    <div id="backups">
      <Card title="Backups">
        <p className="mb-3 text-sm">
          A backup is a zip file with a copy of your data and attachments, saved in the app's data folder on this
          computer. Restoring replaces all current data; the app checks the backup first and keeps your current data
          as <code>qa_companion.db.pre-restore</code>.
        </p>
        <div className="flex items-center gap-3">
          <Button onClick={() => void create()} loading={busy}>
            {busy ? 'Creating…' : 'Create backup now'}
          </Button>
          <p role="status" className="text-sm">
            {message}
          </p>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-800 dark:text-red-200">
            {error}
          </p>
        )}
        <label className="mt-4 block text-sm font-medium">
          Add a backup file from elsewhere (zip)
          <input
            type="file"
            accept=".zip,application/zip"
            className="mt-1 block"
            onChange={(e) => void upload(e.target.files?.[0])}
          />
        </label>
        {items && items.length === 0 && <p className="mt-4">No backups yet.</p>}
        {items && items.length > 0 && (
          <table className="mt-4 w-full text-left text-sm">
            <caption className="sr-only">Existing backups, newest first</caption>
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th scope="col" className="py-2 pr-3">
                  Created
                </th>
                <th scope="col" className="py-2 pr-3">
                  Size
                </th>
                <th scope="col" className="py-2 pr-3">
                  Actions
                </th>
                <th scope="col" className="py-2">
                  Check result
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((b) => {
                const r = results[b.name]
                return (
                  <tr key={b.name} className="border-b border-slate-100 align-top dark:border-slate-800">
                    <td className="py-2 pr-3">
                      {formatDate(b.created_at)}
                      <div className="text-xs text-slate-600 dark:text-slate-300">{b.name}</div>
                    </td>
                    <td className="py-2 pr-3">{formatBytes(b.size_bytes)}</td>
                    <td className="space-x-3 py-2 pr-3 whitespace-nowrap">
                      <a
                        href={api.downloadUrl(b.name)}
                        className="text-accent-700 underline dark:text-accent-300"
                        aria-label={`Download ${b.name}`}
                      >
                        Download
                      </a>
                      <button
                        type="button"
                        onClick={() => void verify(b.name)}
                        className="text-accent-700 underline dark:text-accent-300"
                        aria-label={`Check ${b.name}`}
                      >
                        Check
                      </button>
                      <button
                        type="button"
                        onClick={() => void restore(b.name)}
                        className="text-red-800 underline dark:text-red-300"
                        aria-label={`Restore ${b.name}`}
                      >
                        Restore
                      </button>
                    </td>
                    <td className="py-2" aria-live="polite">
                      {typeof r === 'string' && r}
                      {r && typeof r !== 'string' && (r.valid ? <span>Valid</span> : <VerifyProblems result={r} />)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}

function VerifyProblems({ result }: { result: VerifyResult }) {
  const failed = result.checks.filter((c) => !c.ok)
  return (
    <div className="text-red-800 dark:text-red-200">
      Not valid:
      <ul className="list-disc pl-5">
        {failed.map((c) => (
          <li key={c.name}>
            {c.name}: {c.detail}
          </li>
        ))}
      </ul>
    </div>
  )
}
