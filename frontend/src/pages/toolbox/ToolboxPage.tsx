import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError, api, type MyToolList } from '../../lib/api'
import { usePageTitle } from '../PageTitle'
import { MyToolPanel, MyToolsHelp } from './MyTools'
import { Base64Tool, CurlTool, HashTool, HttpStatusTool, JwtTool, RegexTool, TimestampTool } from './CodecTools'
import { CsvTool, DiffTool } from './DataViewTools'
import { JsonCompareTool, JsonTool, XmlTool } from './JsonXmlTools'
import { BoundaryTool, DateTool, EdgeInputsTool, PairwiseTool, SyntheticTool } from './TestDesignTools'
import CounterTool from './CounterTool'
import HarTool from './HarTool'
import LogTool from './LogTool'
import SessionTool from './SessionTool'
import TableCompareTool from './TableCompareTool'
import UploadFilesTool from './UploadFilesTool'
import RedactTool from './RedactTool'
import SqlTool from './SqlTool'
import Loading from '../../components/Loading'

const TOOLS = [
  { key: 'boundary', group: 'Test design', label: 'Boundary values', el: <BoundaryTool /> },
  { key: 'dates', group: 'Test design', label: 'Date checks', el: <DateTool /> },
  { key: 'pairwise', group: 'Test design', label: 'Pairwise combinations', el: <PairwiseTool /> },
  { key: 'edge', group: 'Test design', label: 'Edge-case inputs', el: <EdgeInputsTool /> },
  { key: 'synthetic', group: 'Test design', label: 'Test patients', el: <SyntheticTool /> },
  { key: 'upload', group: 'Test design', label: 'Upload test files', el: <UploadFilesTool /> },
  { key: 'session', group: 'Test design', label: 'Test session timer', el: <SessionTool /> },
  { key: 'har', group: 'API and logs', label: 'HAR analyser', el: <HarTool /> },
  { key: 'log', group: 'API and logs', label: 'Log viewer', el: <LogTool /> },
  { key: 'curl', group: 'API and logs', label: 'cURL to ticket', el: <CurlTool /> },
  { key: 'json', group: 'API and logs', label: 'JSON format', el: <JsonTool /> },
  { key: 'json-compare', group: 'API and logs', label: 'JSON compare', el: <JsonCompareTool /> },
  { key: 'xml', group: 'API and logs', label: 'XML format', el: <XmlTool /> },
  { key: 'jwt', group: 'API and logs', label: 'JWT decode', el: <JwtTool /> },
  { key: 'timestamp', group: 'API and logs', label: 'Timestamps', el: <TimestampTool /> },
  { key: 'http', group: 'API and logs', label: 'HTTP statuses', el: <HttpStatusTool /> },
  { key: 'encode', group: 'API and logs', label: 'Base64 / URL', el: <Base64Tool /> },
  { key: 'count', group: 'Data', label: 'Character counter', el: <CounterTool /> },
  { key: 'sql', group: 'Data', label: 'SQL playground', el: <SqlTool /> },
  { key: 'csv', group: 'Data', label: 'CSV view', el: <CsvTool /> },
  { key: 'table-compare', group: 'Data', label: 'Table compare', el: <TableCompareTool /> },
  { key: 'diff', group: 'Data', label: 'Text diff', el: <DiffTool /> },
  { key: 'regex', group: 'Data', label: 'Regex test', el: <RegexTool /> },
  { key: 'hash', group: 'Data', label: 'Hash / checksum', el: <HashTool /> },
  { key: 'redact', group: 'Evidence', label: 'Screenshot editor', el: <RedactTool /> },
] as const

const GROUPS = ['Test design', 'API and logs', 'Data', 'Evidence'] as const

export default function ToolboxPage() {
  usePageTitle('Toolbox')
  const [params, setParams] = useSearchParams()
  const asked = params.get('tool') ?? ''
  const initial = asked.startsWith('my:') ? asked : (TOOLS.find((t) => t.key === asked)?.key ?? 'boundary')
  const [active, setActive] = useState<string>(initial)
  const [mine, setMine] = useState<MyToolList | null>(null)
  const [mineError, setMineError] = useState('')

  useEffect(() => {
    api.listMyTools().then(setMine, (e) => setMineError(e instanceof ApiError ? e.message : 'Your tools could not be listed.'))
  }, [])

  const myId = active.startsWith('my:') ? active.slice(3) : null
  const myTool = myId ? mine?.items.find((t) => t.id === myId) : undefined
  const tool = TOOLS.find((t) => t.key === active) ?? TOOLS[0]
  const title = myId === null ? tool.label : myId === '' ? 'How to add your own tools' : (myTool?.name ?? 'My tools')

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
                      'rounded-md border px-3 py-1 text-sm transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.96] ' +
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="w-28 shrink-0 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
            My tools
          </h2>
          <label htmlFor="my-tools-select" className="sr-only">
            Choose one of your tools
          </label>
          <select
            id="my-tools-select"
            value={myId === null ? '-' : 'my:' + myId}
            onChange={(e) => e.target.value !== '-' && choose(e.target.value)}
            className={
              'min-w-0 max-w-full rounded-md border px-3 py-1 text-sm ' +
              (myId !== null
                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900')
            }
          >
            <option value="-">
              {mine === null ? 'Loading…' : mine.items.length ? `Choose one of your ${mine.items.length} tools…` : 'No tools added yet'}
            </option>
            {mine?.items.map((t) => (
              <option key={t.id} value={'my:' + t.id}>
                {t.name}
                {t.problems.length ? ' (needs attention)' : ''}
              </option>
            ))}
            <option value="my:">How to add your own tools</option>
          </select>
        </div>
      </nav>
      <section key={active} aria-labelledby="tool-title" className="animate-enter rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="tool-title" className="mb-3 text-lg font-semibold">
          {title}
        </h2>
        {myId === null ? (
          tool.el
        ) : mineError ? (
          <p role="alert">{mineError}</p>
        ) : mine === null ? (
          <Loading label="Loading your tools…" lines={2} card={false} />
        ) : myId === '' ? (
          <MyToolsHelp folder={mine.folder} />
        ) : myTool ? (
          <MyToolPanel key={myTool.id} tool={myTool} />
        ) : (
          <p>
            No tool called “{myId}” in <code>{mine.folder}</code>. It may have been renamed or removed.
          </p>
        )}
      </section>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Not included: an HTTP client. The app only talks to this computer by design, and Postman already covers it.
      </p>
    </div>
  )
}
