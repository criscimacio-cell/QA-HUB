import { useState } from 'react'
import Button from '../../components/Button'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import type { LabSession } from '../../lib/api'

export type Act = (action: string, params: Record<string, unknown>) => Promise<Record<string, unknown> | null>

/** What the simulated system answered, shown as its own message (not an app error). */
function Reply({ result }: { result: Record<string, unknown> | null }) {
  if (!result) return null
  if (typeof result.error === 'string') return <Notice tone="warn" title="The system says">{result.error}</Notice>
  return (
    <Notice tone="info" title="The system says">
      <pre className="whitespace-pre-wrap text-sm">{JSON.stringify(result, null, 2)}</pre>
    </Notice>
  )
}

export function LoginSim({ session, act }: { session: LabSession; act: Act }) {
  const v = session.view as { test_accounts: { username: string; password: string }[]; attempt_log: Record<string, unknown>[] }
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [result, setResult] = useState<Record<string, unknown> | null>(null)
  return (
    <div className="space-y-4">
      <p className="text-sm">
        Test accounts:{' '}
        {v.test_accounts.map((a) => (
          <code key={a.username} className="mr-2">
            {a.username} / {a.password}
          </code>
        ))}
      </p>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          void act('login', { username, password, remember_me: remember }).then(setResult)
        }}
      >
        <TextField label="Username" value={username} onChange={setUsername} />
        {/* A plain text field on purpose: in this lab you need to see spaces you type. */}
        <TextField label="Password (shown so you can see spaces)" value={password} onChange={setPassword} />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Remember me
        </label>
        <Button type="submit">Sign in</Button>
      </form>
      <div role="status">
        <Reply result={result} />
      </div>
      <Log rows={v.attempt_log} />
    </div>
  )
}

export function ApiSim({ session, act }: { session: LabSession; act: Act }) {
  const v = session.view as {
    tokens: { token: string; who: string }[]
    members: { id: string; clinic: string; coverage: string }[]
    today: string
    request_log: Record<string, unknown>[]
  }
  const [method, setMethod] = useState('GET')
  const [path, setPath] = useState('/members/M-0001/eligibility')
  const [date, setDate] = useState('2026-01-15')
  const [token, setToken] = useState(v.tokens[0].token)
  const [result, setResult] = useState<Record<string, unknown> | null>(null)
  return (
    <div className="space-y-4">
      <p className="text-sm">
        Pretend today is {v.today}. Members:{' '}
        {v.members.map((m) => `${m.id} (clinic ${m.clinic}, covered ${m.coverage})`).join('; ')}.
      </p>
      <div className="flex flex-wrap gap-4">
        <SelectField
          label="Method"
          value={method}
          onChange={setMethod}
          options={['GET', 'POST', 'PUT', 'DELETE'].map((m) => ({ value: m, label: m }))}
        />
        <SelectField
          label="Token"
          value={token}
          onChange={setToken}
          options={[{ value: '', label: 'No token' }, ...v.tokens.map((t) => ({ value: t.token, label: `${t.who} (${t.token})` }))]}
        />
      </div>
      <TextField label="Path" value={path} onChange={setPath} />
      <TextField label="date (query parameter; leave empty to leave it out)" value={date} onChange={setDate} />
      <Button onClick={() => void act('request', { method, path, token, query: date ? { date } : {} }).then(setResult)}>
        Send request
      </Button>
      <div role="status">
        {result && typeof result.status === 'number' && (
          <Notice tone="info" title={`Response: ${result.status}`}>
            <pre className="whitespace-pre-wrap text-sm">{JSON.stringify(result.body, null, 2)}</pre>
          </Notice>
        )}
        {result && typeof result.error === 'string' && <Reply result={result} />}
      </div>
      <Log rows={v.request_log} />
    </div>
  )
}

interface ClaimView {
  claim_id: string
  member: { id: string; name: string; member_type: string }
  service_date: string
  lines: { drug: string; qty: number; unit_price: string; line_total: string }[]
  claim_total: string
  co_pay_rate: string
  member_share: string
  price_list: { drug: string; prices: { from: string; price: string }[] }[]
}

export function ClaimsSim({ session, act }: { session: LabSession; act: Act }) {
  const v = session.view as unknown as ClaimView
  const [serviceDate, setServiceDate] = useState(v.service_date)
  const [memberType, setMemberType] = useState(v.member.member_type)
  const [qty, setQty] = useState<Record<number, string>>({})
  const [newDrug, setNewDrug] = useState(v.price_list[0].drug)
  const [newQty, setNewQty] = useState('1')
  const [result, setResult] = useState<Record<string, unknown> | null>(null)
  const run = (a: string, p: Record<string, unknown>) => void act(a, p).then(setResult)

  return (
    <div className="space-y-4">
      <p>
        Claim <strong>{v.claim_id}</strong> for {v.member.name} ({v.member.id}), member type{' '}
        <strong>{v.member.member_type}</strong>.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <TextField label="Service date (YYYY-MM-DD)" value={serviceDate} onChange={setServiceDate} />
        </div>
        <Button variant="secondary" onClick={() => run('set_service_date', { service_date: serviceDate })}>
          Change service date
        </Button>
        <div>
          <TextField label="Member type" value={memberType} onChange={setMemberType} />
        </div>
        <Button variant="secondary" onClick={() => run('set_member_type', { member_type: memberType })}>
          Change member type
        </Button>
      </div>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Claim lines</caption>
        <thead>
          <tr>
            <th scope="col">Medicine</th>
            <th scope="col">Unit price (₱)</th>
            <th scope="col">Quantity</th>
            <th scope="col">Line total (₱)</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {v.lines.map((ln, i) => (
            <tr key={i} className="border-t border-slate-200 align-middle dark:border-slate-800">
              <td className="py-2">{ln.drug}</td>
              <td>{ln.unit_price}</td>
              <td>
                <label className="sr-only" htmlFor={`qty-${i}`}>
                  Quantity for line {i + 1}
                </label>
                <input
                  id={`qty-${i}`}
                  inputMode="numeric"
                  value={qty[i] ?? String(ln.qty)}
                  onChange={(e) => setQty((q) => ({ ...q, [i]: e.target.value }))}
                  className="w-20 rounded border border-slate-400 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-950"
                />
              </td>
              <td>{ln.line_total}</td>
              <td className="space-x-2 whitespace-nowrap">
                <Button variant="secondary" onClick={() => run('set_quantity', { line: i, qty: qty[i] ?? ln.qty })}>
                  Update line {i + 1}
                </Button>
                <Button variant="secondary" onClick={() => run('remove_line', { line: i })}>
                  Remove line {i + 1}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-end gap-2">
        <SelectField
          label="Add medicine"
          value={newDrug}
          onChange={setNewDrug}
          options={v.price_list.map((p) => ({ value: p.drug, label: p.drug }))}
        />
        <div>
          <TextField label="Quantity" value={newQty} onChange={setNewQty} />
        </div>
        <Button variant="secondary" onClick={() => run('add_line', { drug: newDrug, qty: newQty })}>
          Add line
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-1 sm:w-80">
        <dt>Claim total</dt>
        <dd>₱{v.claim_total}</dd>
        <dt>Member share rate</dt>
        <dd>{v.co_pay_rate}</dd>
        <dt>Member share</dt>
        <dd>₱{v.member_share}</dd>
      </dl>
      <div role="status">
        <Reply result={result} />
      </div>
      <details>
        <summary className="cursor-pointer font-medium">Price list</summary>
        <ul className="mt-2 list-disc pl-6 text-sm">
          {v.price_list.map((p) => (
            <li key={p.drug}>
              {p.drug}: {p.prices.map((x) => `₱${x.price} from ${x.from}`).join('; ')}
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}

function Log({ rows }: { rows: Record<string, unknown>[] }) {
  if (!rows.length) return null
  return (
    <details>
      <summary className="cursor-pointer font-medium">History ({rows.length})</summary>
      <ol className="mt-2 space-y-1 text-sm">
        {rows
          .slice()
          .reverse()
          .map((r, i) => (
            <li key={i}>
              <code className="break-all">{JSON.stringify(r)}</code>
            </li>
          ))}
      </ol>
    </details>
  )
}
