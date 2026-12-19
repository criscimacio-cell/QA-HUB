import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { usePageTitle } from '../PageTitle'
import RedactTool from './RedactTool'
import SqlTool from './SqlTool'
import {
  Base64Tool,
  CsvTool,
  DiffTool,
  HashTool,
  HttpStatusTool,
  JsonCompareTool,
  JsonTool,
  JwtTool,
  RegexTool,
  SyntheticTool,
  XmlTool,
} from './TextTools'

const TOOLS = [
  { key: 'json', label: 'JSON format', el: <JsonTool /> },
  { key: 'json-compare', label: 'JSON compare', el: <JsonCompareTool /> },
  { key: 'xml', label: 'XML format', el: <XmlTool /> },
  { key: 'jwt', label: 'JWT decode', el: <JwtTool /> },
  { key: 'encode', label: 'Base64 / URL', el: <Base64Tool /> },
  { key: 'regex', label: 'Regex test', el: <RegexTool /> },
  { key: 'diff', label: 'Text diff', el: <DiffTool /> },
  { key: 'synthetic', label: 'Test patients', el: <SyntheticTool /> },
  { key: 'csv', label: 'CSV view', el: <CsvTool /> },
  { key: 'sql', label: 'SQL playground', el: <SqlTool /> },
  { key: 'hash', label: 'SHA-256', el: <HashTool /> },
  { key: 'http', label: 'HTTP statuses', el: <HttpStatusTool /> },
  { key: 'redact', label: 'Redact screenshot', el: <RedactTool /> },
] as const

export default function ToolboxPage() {
  usePageTitle('Toolbox')
  const [params, setParams] = useSearchParams()
  const initial = TOOLS.find((t) => t.key === params.get('tool'))?.key ?? 'json'
  const [active, setActive] = useState<string>(initial)
  const tool = TOOLS.find((t) => t.key === active) ?? TOOLS[0]

  const choose = (key: string) => {
    setActive(key)
    setParams({ tool: key }, { replace: true })
  }

  return (
    <div className="space-y-4">
      <h1>Toolbox</h1>
      <p className="text-slate-700 dark:text-slate-300">
        Everyday QA utilities. They run in your browser or on this computer: nothing you paste here is sent anywhere.
      </p>
      <nav aria-label="Tools">
        <ul className="flex flex-wrap gap-2">
          {TOOLS.map((t) => (
            <li key={t.key}>
              <button
                type="button"
                aria-pressed={t.key === active}
                onClick={() => choose(t.key)}
                className={
                  'rounded-md border px-3 py-1 text-sm transition-colors duration-100 ' +
                  (t.key === active
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                    : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800')
                }
              >
                {t.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <section aria-labelledby="tool-title" className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="tool-title" className="mb-3 text-lg font-semibold">
          {tool.label}
        </h2>
        {tool.el}
      </section>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Not included: an HTTP client. The app only talks to this computer by design, and Postman already covers it.
      </p>
    </div>
  )
}
