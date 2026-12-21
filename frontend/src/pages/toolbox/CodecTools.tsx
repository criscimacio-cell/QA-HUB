import { useEffect, useMemo, useState } from 'react'
import Button from '../../components/Button'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { formatBytes } from '../../lib/format'
import { convertTimestamp, curlForTicket, isSecretName, parseCurl } from '../../lib/qaTools'
import { decodeJwt, urlDecode } from '../../lib/tools'
import {
  HASH_ALGOS,
  HTTP_STATUS_LIST,
  JWT_CLAIMS,
  REGEX_LIBRARY,
  STATUS_CLASSES,
  ZONES,
  base64ToBytes,
  bytesToBase64,
  bytesToText,
  cleanCurl,
  downloadBlob,
  fromHex,
  hashBytes,
  highlightPieces,
  htmlDecode,
  htmlEncode,
  matchChecksum,
  parseUrl,
  regexReplace,
  relativeTime,
  runRegex,
  sniffBytes,
  textKind,
  tidyRequest,
  toHex,
  verifyJwt,
  wallClockToEpoch,
  type HashAlgo,
  type VerifyResult,
} from '../../lib/toolsPro'
import { Check, Choice, CopyButton, Facts, FileButton, Mono, PRE, Result, ROW, TD, TH } from './kit'

// ---- JWT ---------------------------------------------------------------------------------

const PART_STYLE = ['text-red-800 dark:text-red-300', 'text-violet-800 dark:text-violet-300', 'text-sky-800 dark:text-sky-300']

function ClaimsTable({ caption, data, now }: { caption: string; data: unknown; now: number }) {
  if (!data || typeof data !== 'object') return null
  return (
    <table className="w-full text-sm">
      <caption className="text-left font-medium">{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className={TH}>Claim</th>
          <th scope="col" className={TH}>Value</th>
          <th scope="col" className={TH}>Meaning</th>
        </tr>
      </thead>
      <tbody>
        {Object.entries(data as Record<string, unknown>).map(([k, v]) => {
          const isTime = ['exp', 'iat', 'nbf', 'auth_time'].includes(k) && typeof v === 'number'
          return (
            <tr key={k} className={ROW}>
              <td className={TD + ' font-mono'}>{k}</td>
              <td className={TD + ' font-mono break-all'}>
                {JSON.stringify(v)}
                {isTime && (
                  <div className="font-sans break-normal text-slate-700 dark:text-slate-300">
                    {new Date((v as number) * 1000).toISOString().replace('.000Z', 'Z')} ({relativeTime((v as number) * 1000, now)})
                  </div>
                )}
              </td>
              <td className={TD}>{JWT_CLAIMS[k] ?? ''}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function JwtTool() {
  const [text, setText] = useState('')
  const [key, setKey] = useState('')
  const [verify, setVerify] = useState<VerifyResult | null>(null)
  const now = Date.now()
  const result = useMemo(() => (text.trim() ? decodeJwt(text, now) : null), [text, now])
  const parts = text.trim().split('.')
  const payload = result?.ok ? (result.value.payload as Record<string, unknown>) : null
  const header = result?.ok ? (result.value.header as Record<string, unknown>) : null
  const exp = typeof payload?.exp === 'number' ? payload.exp * 1000 : null
  const nbf = typeof payload?.nbf === 'number' ? payload.nbf * 1000 : null
  const alg = String(header?.alg ?? '')

  return (
    <div className="space-y-3">
      <TextField label="Token" value={text} onChange={(v) => (setText(v), setVerify(null))} multiline rows={4} help="Use test tokens. A real token is a password: anyone holding it can act as that user." />
      <Notice tone="warn">Decoding only shows what is inside. The signature is NOT verified until you check it below, so the content may have been changed.</Notice>
      {parts.length === 3 && result?.ok && (
        <div>
          <span className="text-sm font-medium">Encoded parts (header . payload . signature)</span>
          <pre tabIndex={0} aria-label="Encoded parts" className={PRE + ' break-all whitespace-pre-wrap'}>
            {parts.map((p, i) => (
              <span key={i}>
                <span className={PART_STYLE[i]}>{p}</span>
                {i < 2 && '.'}
              </span>
            ))}
          </pre>
        </div>
      )}
      {result && !result.ok && <Notice tone="error">{result.error}</Notice>}
      {result?.ok && (
        <>
          <div className="space-y-2">
            {alg === 'none' && <Notice tone="error" title='alg is "none"'>This token is not signed. A server that accepts it lets anyone change the payload: a security defect.</Notice>}
            {exp !== null && <Notice tone={exp < now ? 'warn' : 'good'}>{exp < now ? `Expired ${relativeTime(exp, now)}.` : `Valid until ${new Date(exp).toISOString().replace('.000Z', 'Z')} (${relativeTime(exp, now)}).`}</Notice>}
            {nbf !== null && nbf > now && <Notice tone="warn">Not valid yet: starts {relativeTime(nbf, now)}.</Notice>}
            {exp === null && <Notice tone="warn">No exp claim: this token never expires.</Notice>}
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <ClaimsTable caption="Header" data={result.value.header} now={now} />
            <ClaimsTable caption="Payload" data={result.value.payload} now={now} />
          </div>
          <Result label="Payload JSON" value={JSON.stringify(result.value.payload, null, 2)} />
          <section className="space-y-2 rounded-md border border-slate-200 p-3 dark:border-slate-800">
            <h3 className="font-semibold">Verify the signature</h3>
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Decoding does not prove the token is genuine. {alg.startsWith('HS') ? 'Enter the shared secret' : 'Paste the public key (PEM)'} for {alg || 'this algorithm'}. Checked in this browser; nothing is sent.
            </p>
            <TextField label={alg.startsWith('HS') ? 'Secret' : 'Public key (PEM)'} value={key} onChange={(v) => (setKey(v), setVerify(null))} multiline={!alg.startsWith('HS')} rows={4} />
            <Button variant="secondary" onClick={async () => setVerify(await verifyJwt(text, key))}>
              Verify signature
            </Button>
            {verify && (verify.ok ? <Notice tone={verify.valid ? 'good' : 'error'}>{verify.note}</Notice> : <Notice tone="error">{verify.error}</Notice>)}
          </section>
        </>
      )}
    </div>
  )
}

// ---- Base64 / URL / HTML / Hex -----------------------------------------------------------

type CodecMode = 'base64' | 'url' | 'html' | 'hex'

export function Base64Tool() {
  const [mode, setMode] = useState<CodecMode>('base64')
  const [dir, setDir] = useState<'encode' | 'decode'>('encode')
  const [text, setText] = useState('')
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null)
  const [urlSafe, setUrlSafe] = useState(false)
  const [component, setComponent] = useState(true)
  const [error, setError] = useState('')

  const out = useMemo(() => {
    if (mode === 'base64') {
      if (dir === 'encode') {
        const b = file ? file.bytes : new TextEncoder().encode(text)
        return b.length ? { ok: true as const, value: bytesToBase64(b, urlSafe) } : null
      }
      if (!text.trim()) return null
      const r = base64ToBytes(text)
      if (!r.ok) return r
      const kind = sniffBytes(r.value)
      const asText = kind ? null : bytesToText(r.value)
      return { ok: true as const, value: asText ?? '', bytes: r.value, kind: kind ?? (asText !== null ? textKind(asText) : { label: 'Binary data', ext: 'bin', mime: 'application/octet-stream' }), binary: asText === null }
    }
    if (!text) return null
    if (mode === 'url') return dir === 'encode' ? { ok: true as const, value: component ? encodeURIComponent(text) : encodeURI(text) } : urlDecode(text)
    if (mode === 'html') return { ok: true as const, value: dir === 'encode' ? htmlEncode(text) : htmlDecode(text) }
    if (dir === 'encode') return { ok: true as const, value: toHex(new TextEncoder().encode(text)) }
    const h = fromHex(text)
    if (!h.ok) return h
    return { ok: true as const, value: bytesToText(h.value) ?? '(not UTF-8 text)' }
  }, [mode, dir, text, file, urlSafe, component])

  const url = mode === 'url' && /^https?:\/\//i.test(text.trim()) ? parseUrl(text) : null
  const decoded = out && out.ok && 'bytes' in out ? out : null

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Choice
          legend="Type"
          value={mode}
          onChange={(m) => (setMode(m), setFile(null))}
          options={[
            { value: 'base64', label: 'Base64' },
            { value: 'url', label: 'URL' },
            { value: 'html', label: 'HTML entities' },
            { value: 'hex', label: 'Hex' },
          ]}
        />
        <Choice legend="Direction" value={dir} onChange={(d) => (setDir(d), setFile(null))} options={[{ value: 'encode', label: 'Encode' }, { value: 'decode', label: 'Decode' }]} />
        {mode === 'base64' && dir === 'encode' && <Check label="URL-safe (- and _, no padding)" checked={urlSafe} onChange={setUrlSafe} />}
        {mode === 'url' && dir === 'encode' && <Check label="Encode as a parameter value (also / ? & =)" checked={component} onChange={setComponent} />}
      </div>
      {mode === 'base64' && dir === 'encode' && (
        <div className="flex flex-wrap items-center gap-2">
          <FileButton label="Encode a file" onBytes={(b, name) => (setFile({ name, bytes: b }), setError(''))} onError={setError} />
          {file && (
            <>
              <span className="text-sm">
                {file.name} ({formatBytes(file.bytes.length)})
              </span>
              <Button variant="secondary" className="px-2 py-1" onClick={() => setFile(null)}>
                Use text instead
              </Button>
            </>
          )}
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {!file && (
        <TextField
          label={dir === 'encode' ? 'Text' : mode === 'base64' ? 'Base64 (or a data: URI)' : 'Encoded text'}
          value={text}
          onChange={setText}
          multiline
          rows={6}
          help={mode === 'base64' && dir === 'decode' ? 'PDFs, images and zips inside API payloads are recognised and can be downloaded.' : undefined}
        />
      )}
      {out && !out.ok && <Notice tone="error">{out.error}</Notice>}
      {decoded && (
        <Facts items={[`${decoded.kind.label}`, formatBytes(decoded.bytes.length)]} />
      )}
      {decoded?.binary ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => downloadBlob(`decoded.${decoded.kind.ext}`, decoded.bytes as BlobPart, decoded.kind.mime)}>Download decoded file</Button>
          {decoded.kind.mime.startsWith('image/') && (
            <img alt="Decoded image preview" src={`data:${decoded.kind.mime};base64,${bytesToBase64(decoded.bytes)}`} className="max-h-48 rounded border border-slate-200 dark:border-slate-800" />
          )}
        </div>
      ) : (
        out?.ok && (
          <>
            <Result label="Result" value={out.value} />
            {mode === 'base64' && dir === 'encode' && file && (
              <CopyButton text={`data:${sniffBytes(file.bytes)?.mime ?? 'application/octet-stream'};base64,${out.value}`} label="Copy as data: URI" />
            )}
            {decoded && !decoded.binary && (
              <Button variant="secondary" className="px-2 py-1" onClick={() => downloadBlob(`decoded.${decoded.kind.ext}`, decoded.bytes as BlobPart, decoded.kind.mime)}>
                Download as .{decoded.kind.ext}
              </Button>
            )}
          </>
        )
      )}
      {url?.ok && (
        <table className="w-full text-sm">
          <caption className="text-left font-medium">URL parts</caption>
          <tbody>
            {(
              [
                ['Protocol', url.value.protocol],
                ['Host', url.value.host],
                ['Port', url.value.port || '(default)'],
                ['Path', url.value.path],
                ['Fragment', url.value.hash || '(none)'],
              ] as const
            ).map(([k, v]) => (
              <tr key={k} className={ROW}>
                <th scope="row" className={TD + ' font-medium'}>{k}</th>
                <td className={TD + ' font-mono break-all'}>{v}</td>
              </tr>
            ))}
            {url.value.params.map(([k, v], i) => (
              <tr key={'p' + i} className={ROW}>
                <th scope="row" className={TD + ' font-medium'}>
                  Parameter <Mono>{k}</Mono>
                </th>
                <td className={TD + ' font-mono break-all'}>{isSecretName(k) ? '•••• (hidden: looks like a secret)' : v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

// ---- Hash / checksum ---------------------------------------------------------------------

export function HashTool() {
  const [text, setText] = useState('')
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null)
  const [key, setKey] = useState('')
  const [fmt, setFmt] = useState<'hex' | 'HEX' | 'base64'>('hex')
  const [expected, setExpected] = useState('')
  const [results, setResults] = useState<Record<string, Uint8Array>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    const input = file ? file.bytes : new TextEncoder().encode(text)
    Promise.all(HASH_ALGOS.filter((a) => !(key && a === 'MD5')).map(async (a) => [a, await hashBytes(input, a as HashAlgo, key)] as const)).then(
      (r) => live && setResults(Object.fromEntries(r)),
    )
    return () => {
      live = false
    }
  }, [text, file, key])

  const show = (b: Uint8Array) => (fmt === 'base64' ? bytesToBase64(b) : fmt === 'HEX' ? toHex(b, '').toUpperCase() : toHex(b, ''))
  const match = matchChecksum(expected, results)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <FileButton label="Hash a file" maxBytes={500 * 1024 * 1024} onBytes={(b, name) => (setFile({ name, bytes: b }), setError(''))} onError={setError} />
        {file && (
          <>
            <span className="text-sm">
              {file.name} ({formatBytes(file.bytes.length)})
            </span>
            <Button variant="secondary" className="px-2 py-1" onClick={() => setFile(null)}>
              Use text instead
            </Button>
          </>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!file && <TextField label="Text" value={text} onChange={setText} multiline rows={4} help="Hashed exactly as typed (UTF-8), including spaces and line breaks." />}
      <div className="grid gap-3 md:grid-cols-2">
        <TextField label="HMAC key (optional)" value={key} onChange={setKey} help="With a key, the SHA results are HMACs (used to sign webhooks and API requests)." />
        <TextField label="Expected checksum (optional)" value={expected} onChange={setExpected} help="Paste the checksum you were given to compare." />
      </div>
      <Choice legend="Show as" value={fmt} onChange={setFmt} options={[{ value: 'hex', label: 'hex' }, { value: 'HEX', label: 'HEX' }, { value: 'base64', label: 'Base64' }]} />
      {match === '' && <Notice tone="error">Does not match any of the results below. The file or text differs from the original (or the checksum is for another algorithm).</Notice>}
      {match && <Notice tone="good">Matches the {match} result.</Notice>}
      <table className="w-full text-sm">
        <caption className="sr-only">Hash results</caption>
        <thead>
          <tr>
            <th scope="col" className={TH}>Algorithm</th>
            <th scope="col" className={TH}>Result</th>
            <th scope="col" className={TH}>
              <span className="sr-only">Copy</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {HASH_ALGOS.map((a) => (
            <tr key={a} className={ROW}>
              <th scope="row" className={TD + ' font-medium whitespace-nowrap'}>
                {key && a !== 'MD5' ? `HMAC-${a}` : a}
                {(a === 'MD5' || a === 'SHA-1') && <span className="block text-xs font-normal text-slate-600 dark:text-slate-400">checksums only, not secure</span>}
              </th>
              <td className={TD + ' font-mono break-all'} aria-label={`${a} result`}>
                {key && a === 'MD5' ? '(no HMAC for MD5 here)' : results[a] ? show(results[a]) : '…'}
              </td>
              <td className={TD}>{results[a] && <CopyButton text={show(results[a])} label={`Copy ${a}`} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---- Regex -------------------------------------------------------------------------------

const FLAGS = [
  { f: 'g', label: 'g: all matches' },
  { f: 'i', label: 'i: ignore case' },
  { f: 'm', label: 'm: ^ $ per line' },
  { f: 's', label: 's: . matches newline' },
  { f: 'u', label: 'u: Unicode' },
] as const

export function RegexTool() {
  const [pattern, setPattern] = useState('')
  const [flags, setFlags] = useState('g')
  const [text, setText] = useState('')
  const [replace, setReplace] = useState('')
  const [preset, setPreset] = useState('')
  const result = useMemo(() => (pattern ? runRegex(pattern, flags, text) : null), [pattern, flags, text])
  const replaced = pattern && replace ? regexReplace(pattern, flags, text, replace) : null
  const toggle = (f: string) => setFlags((cur) => (cur.includes(f) ? cur.replace(f, '') : cur + f))

  return (
    <div className="space-y-3">
      <SelectField
        label="Start from a common pattern"
        inline
        value={preset}
        onChange={(v) => {
          setPreset(v)
          const p = REGEX_LIBRARY.find((x) => x.label === v)
          if (p) {
            setPattern(p.pattern)
            setFlags(p.flags)
            setText(p.sample)
          }
        }}
        options={[{ value: '', label: 'Choose…' }, ...REGEX_LIBRARY.map((p) => ({ value: p.label, label: p.label }))]}
      />
      <TextField label="Pattern" value={pattern} onChange={setPattern} placeholder="e.g. ^TEST-\d{5}$" help={pattern ? `As JavaScript: /${pattern}/${flags}` : 'JavaScript regex syntax (same as most web apps’ front ends).'} />
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="mb-1 text-sm font-medium">Flags</legend>
        {FLAGS.map(({ f, label }) => (
          <Check key={f} label={label} checked={flags.includes(f)} onChange={() => toggle(f)} />
        ))}
      </fieldset>
      <TextField label="Test text" value={text} onChange={setText} multiline rows={6} />
      {result && !result.ok && <Notice tone="error">{result.error}</Notice>}
      {result?.ok && (
        <div className="space-y-2" aria-live="polite">
          <p className="font-medium">
            {result.value.length} {result.value.length === 1 ? 'match' : 'matches'}
            {!flags.includes('g') && result.value.length === 1 && ' (first only: turn on g for all)'}
          </p>
          {text && (
            <pre aria-label="Highlighted matches" tabIndex={0} className={PRE + ' whitespace-pre-wrap'}>
              {highlightPieces(text, result.value).map((p, i) =>
                p.hit === null ? (
                  <span key={i}>{p.text}</span>
                ) : (
                  <mark key={i} className={(p.hit % 2 ? 'bg-sky-200 dark:bg-sky-800' : 'bg-amber-200 dark:bg-amber-700') + ' rounded-sm text-inherit'}>
                    {p.text}
                  </mark>
                ),
              )}
            </pre>
          )}
          {result.value.length > 0 && (
            <div tabIndex={0} className="max-h-80 overflow-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Matches</caption>
                <thead>
                  <tr>
                    <th scope="col" className={TH}>#</th>
                    <th scope="col" className={TH}>At</th>
                    <th scope="col" className={TH}>Match</th>
                    <th scope="col" className={TH}>Groups</th>
                  </tr>
                </thead>
                <tbody>
                  {result.value.slice(0, 500).map((m, i) => (
                    <tr key={i} className={ROW}>
                      <td className={TD}>{i + 1}</td>
                      <td className={TD}>{m.index}</td>
                      <td className={TD + ' font-mono break-all'}>{JSON.stringify(m.text)}</td>
                      <td className={TD + ' font-mono break-all'}>{m.groups.map((g) => `${g.name}: ${g.value === undefined ? '(none)' : JSON.stringify(g.value)}`).join('  ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <TextField label="Replace with (optional)" value={replace} onChange={setReplace} placeholder="$1, $<name>, $& (whole match)" />
      {replaced && !replaced.ok && <Notice tone="error">{replaced.error}</Notice>}
      {replaced?.ok && <Result label="After replace" value={replaced.value} />}
      <details>
        <summary className="cursor-pointer font-medium">Cheat sheet</summary>
        <table className="mt-2 text-sm">
          <tbody>
            {[
              ['\\d \\w \\s', 'digit, word character, whitespace (\\D \\W \\S = not)'],
              ['.', 'any character except newline (with s: any)'],
              ['^ $', 'start / end of text (with m: of each line)'],
              ['\\b', 'word boundary'],
              ['[abc] [^abc] [a-z]', 'one of, none of, range'],
              ['* + ? {2,5}', '0+, 1+, 0 or 1, 2 to 5 times (add ? for as few as possible)'],
              ['(x) (?<name>x) (?:x)', 'group, named group, group without capture'],
              ['a|b', 'a or b'],
              ['(?=x) (?!x) (?<=x) (?<!x)', 'followed by, not followed by, preceded by, not preceded by'],
            ].map(([k, v]) => (
              <tr key={k} className={ROW}>
                <td className={TD + ' font-mono'}>{k}</td>
                <td className={TD}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

// ---- HTTP statuses -----------------------------------------------------------------------

export function HttpStatusTool() {
  const [q, setQ] = useState('')
  const [cls, setCls] = useState<number | null>(null)
  const rows = HTTP_STATUS_LIST.filter(
    (s) => (cls === null || Math.floor(s.code / 100) === cls) && `${s.code} ${s.name} ${s.meaning} ${s.check}`.toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <div className="space-y-3">
      <TextField label="Filter" value={q} onChange={setQ} placeholder="e.g. 4, token, upload, timeout" />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Status class">
        {STATUS_CLASSES.map((c) => (
          <button
            key={c.prefix}
            type="button"
            aria-pressed={cls === c.prefix}
            onClick={() => setCls(cls === c.prefix ? null : c.prefix)}
            className={
              'rounded-md border px-2.5 py-1 text-sm ' +
              (cls === c.prefix
                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-300 bg-white hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800')
            }
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className="text-sm" role="status">
        {rows.length} {rows.length === 1 ? 'status' : 'statuses'}
      </p>
      <table className="w-full text-sm">
        <caption className="sr-only">HTTP status codes</caption>
        <thead>
          <tr>
            <th scope="col" className={TH}>Code</th>
            <th scope="col" className={TH}>Name</th>
            <th scope="col" className={TH}>What it usually means</th>
            <th scope="col" className={TH}>What to check as a tester</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.code} className={ROW}>
              <td className={TD + ' font-mono'}>{s.code}</td>
              <td className={TD}>{s.name}</td>
              <td className={TD}>{s.meaning}</td>
              <td className={TD}>{s.check}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---- Timestamps --------------------------------------------------------------------------

export function TimestampTool() {
  const [now, setNow] = useState(() => Date.now())
  const [text, setText] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('08:00')
  const [zone, setZone] = useState('Asia/Manila')
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const one = lines.length === 1 ? convertTimestamp(lines[0]) : null
  const built = date ? wallClockToEpoch(date, time, zone) : null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-slate-200 p-3 text-sm dark:border-slate-800">
        <span className="font-medium">Now</span>
        <span className="font-mono">{Math.floor(now / 1000)}</span>
        <span className="font-mono">{new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z')}</span>
        <CopyButton text={String(Math.floor(now / 1000))} label="Copy seconds" />
        <CopyButton text={String(now)} label="Copy milliseconds" />
        <CopyButton text={new Date(now).toISOString()} label="Copy ISO" />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <TextField
            label="Timestamp or date"
            value={text}
            onChange={setText}
            multiline
            rows={Math.min(8, Math.max(2, lines.length + 1))}
            help="Unix seconds or milliseconds (from logs and APIs), or an ISO date such as 2026-12-19T08:00:00+08:00. One per line to convert many."
          />
        </div>
        <Button variant="secondary" onClick={() => setText(String(Math.floor(Date.now() / 1000)))}>
          Now
        </Button>
      </div>
      {one && !one.ok && <Notice tone="error">{one.error}</Notice>}
      {one?.ok && (
        <>
          <p className="text-sm">
            {one.value.read} That is {relativeTime(one.value.epochMillis, now)}.
          </p>
          <table className="w-full text-sm">
            <caption className="sr-only">Converted time</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>As</th>
                <th scope="col" className={TH}>Value</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['UTC (ISO)', one.value.utc, true],
                  ['Philippines (Asia/Manila)', one.value.manila, false],
                  ['This computer', one.value.local, false],
                  ['Unix seconds', String(one.value.epochSeconds), true],
                  ['Unix milliseconds', String(one.value.epochMillis), true],
                  ['RFC 2822 (e-mail, HTTP headers)', new Date(one.value.epochMillis).toUTCString(), true],
                ] as const
              ).map(([k, v, mono]) => (
                <tr key={k} className={ROW}>
                  <td className={TD}>{k}</td>
                  <td className={TD + (mono ? ' font-mono' : '')}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {lines.length > 1 && (
        <table className="w-full text-sm">
          <caption className="text-left font-medium">{lines.length} timestamps</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>Input</th>
              <th scope="col" className={TH}>UTC</th>
              <th scope="col" className={TH}>Philippines</th>
              <th scope="col" className={TH}>When</th>
            </tr>
          </thead>
          <tbody>
            {lines.slice(0, 500).map((l, i) => {
              const r = convertTimestamp(l)
              return (
                <tr key={i} className={ROW}>
                  <td className={TD + ' font-mono'}>{l}</td>
                  {r.ok ? (
                    <>
                      <td className={TD + ' font-mono'}>{r.value.utc}</td>
                      <td className={TD}>{r.value.manila}</td>
                      <td className={TD}>{relativeTime(r.value.epochMillis, now)}</td>
                    </>
                  ) : (
                    <td className={TD} colSpan={3}>
                      Not a timestamp or ISO date.
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <section className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        <h3 className="font-semibold">Date and time to timestamp</h3>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium">
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="text-sm font-medium">
            Time
            <input type="time" step={1} value={time} onChange={(e) => setTime(e.target.value)} className="mt-1 block rounded-md border border-slate-300 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <SelectField label="Time zone" value={zone} onChange={setZone} options={ZONES.map((z) => ({ value: z.value, label: z.label }))} />
        </div>
        {built && !built.ok && <Notice tone="error">{built.error}</Notice>}
        {built?.ok && (
          <Facts items={[`Unix seconds ${Math.floor(built.value / 1000)}`, `milliseconds ${built.value}`, `UTC ${new Date(built.value).toISOString()}`]} />
        )}
        {built?.ok && <CopyButton text={String(Math.floor(built.value / 1000))} label="Copy Unix seconds" />}
      </section>
    </div>
  )
}

// ---- cURL to ticket ----------------------------------------------------------------------

type CurlFormat = 'ticket' | 'markdown' | 'jira' | 'curl'
const HIDDEN = '•••• (hidden)'

export function CurlTool() {
  const [text, setText] = useState('')
  const [hide, setHide] = useState(true)
  const [noise, setNoise] = useState(true)
  const [fmt, setFmt] = useState<CurlFormat>('ticket')
  const parsed = text.trim() ? parseCurl(text) : null
  const req = parsed?.ok ? tidyRequest(parsed.value, noise) : null
  const hider = (k: string, v: string) => (hide && isSecretName(k) ? HIDDEN : v)
  const ticket = req ? curlForTicket(req, hide) : ''
  const output = !req
    ? ''
    : fmt === 'ticket'
      ? ticket
      : fmt === 'markdown'
        ? '```http\n' + ticket + '\n```'
        : fmt === 'jira'
          ? '{code}\n' + ticket + '\n{code}'
          : cleanCurl(req, hider, hide)
  const dropped = parsed?.ok && req ? parsed.value.headers.length - req.headers.length : 0

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        In browser DevTools (Network tab) or Postman, copy a request as cURL and paste it here. You get readable request text for a defect, with tokens, cookies and passwords hidden. Nothing is sent anywhere.
      </p>
      <TextField label="cURL command" value={text} onChange={setText} multiline rows={6} />
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <Check label="Hide tokens, cookies, passwords and keys (recommended)" checked={hide} onChange={setHide} />
        <Check label="Leave out browser headers (sec-ch-ua, user-agent, accept-language…)" checked={noise} onChange={setNoise} />
      </div>
      {parsed && !parsed.ok && <Notice tone="error">{parsed.error}</Notice>}
      {req && (
        <>
          {!hide && <Notice tone="warn">Secrets are shown. Do not paste this into a ticket or chat.</Notice>}
          <Facts
            items={[
              `${req.method} ${new URL(req.url).host}`,
              `${req.query.length} query ${req.query.length === 1 ? 'parameter' : 'parameters'}`,
              `${req.headers.length} headers`,
              dropped > 0 && `${dropped} browser headers left out`,
              req.body !== null && `body ${formatBytes(new TextEncoder().encode(req.body).length)}`,
            ]}
          />
          <Choice
            legend="Format"
            value={fmt}
            onChange={setFmt}
            options={[
              { value: 'ticket', label: 'Ticket text' },
              { value: 'markdown', label: 'Markdown' },
              { value: 'jira', label: 'Jira' },
              { value: 'curl', label: 'Clean cURL' },
            ]}
          />
          <Result label="Request for the ticket" value={output} />
          {fmt === 'curl' && hide && <p className="text-sm text-slate-700 dark:text-slate-300">Hidden values are replaced, so this command will not run as is. Developers can put their own token back.</p>}
        </>
      )}
    </div>
  )
}

