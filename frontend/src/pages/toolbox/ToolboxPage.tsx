import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { usePageTitle } from '../PageTitle'
import { BoundaryTool, CurlTool, DateTool, EdgeInputsTool, PairwiseTool, TimestampTool } from './QaTools'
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
  { key: 'boundary', group: 'Test design', label: 'Boundary values', el: <BoundaryTool /> },
  { key: 'dates', group: 'Test design', label: 'Date checks', el: <DateTool /> },
  { key: 'pairwise', group: 'Test design', label: 'Pairwise combinations', el: <PairwiseTool /> },
  { key: 'edge', group: 'Test design', label: 'Edge-case inputs', el: <EdgeInputsTool /> },
  { key: 'synthetic', group: 'Test design', label: 'Test patients', el: <SyntheticTool /> },
  { key: 'curl', group: 'API and logs', label: 'cURL to ticket', el: <CurlTool /> },
  { key: 'json', group: 'API and logs', label: 'JSON format', el: <JsonTool /> },
  { key: 'json-compare', group: 'API and logs', label: 'JSON compare', el: <JsonCompareTool /> },
  { key: 'xml', group: 'API and logs', label: 'XML format', el: <XmlTool /> },
  { key: 'jwt', group: 'API and logs', label: 'JWT decode', el: <JwtTool /> },
  { key: 'timestamp', group: 'API and logs', label: 'Timestamps', el: <TimestampTool /> },
  { key: 'http', group: 'API and logs', label: 'HTTP statuses', el: <HttpStatusTool /> },
  { key: 'encode', group: 'API and logs', label: 'Base64 / URL', el: <Base64Tool /> },
  { key: 'sql', group: 'Data', label: 'SQL playground', el: <SqlTool /> },
  { key: 'csv', group: 'Data', label: 'CSV view', el: <CsvTool /> },
  { key: 'diff', group: 'Data', label: 'Text diff', el: <DiffTool /> },
  { key: 'regex', group: 'Data', label: 'Regex test', el: <RegexTool /> },
  { key: 'hash', group: 'Data', label: 'SHA-256', el: <HashTool /> },
  { key: 'redact', group: 'Evidence', label: 'Redact screenshot', el: <RedactTool /> },
] as const

const GROUPS = ['Test design', 'API and logs', 'Data', 'Evidence'] as const

export default function ToolboxPage() {
  usePageTitle('Toolbox')
  const [params, setParams] = useSearchParams()
  const initial = TOOLS.find((t) => t.key === params.get('tool'))?.key ?? 'boundary'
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
      <nav aria-label="Tools" className="space-y-2">
        {GROUPS.map((g) => (
          <div key={g} className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
            <h2 className="w-28 shrink-0 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
              {g}
            </h2>
            <ul className="flex flex-1 flex-wrap gap-2">
              {TOOLS.filter((t) => t.group === g).map((t) => (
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
          </div>
        ))}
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
