// Upload test files: exact sizes, sizes around a limit, and tricky files, made in the browser.
import { useState, type ReactNode } from 'react'
import Button from '../../components/Button'
import { SelectField, TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { downloadBlob } from '../../lib/toolsPro'
import { boundarySizes, KINDS, makeOfSize, MAX_BYTES, minSize, showSize, trickyFiles, UNIT_BYTES, type Kind, type SizeUnit } from '../../lib/uploadFiles'
import { Choice, ROW, TD, TH } from './kit'

const UNITS: { value: SizeUnit; label: string }[] = [
  { value: 'B', label: 'bytes' },
  { value: 'KB', label: 'KB (1,000)' },
  { value: 'KiB', label: 'KiB (1,024)' },
  { value: 'MB', label: 'MB (1,000,000)' },
  { value: 'MiB', label: 'MiB (1,048,576)' },
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-slate-200 pt-4 first:border-t-0 first:pt-0 dark:border-slate-800">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  )
}

const ext = (k: Kind) => (k === 'jpg' ? 'jpg' : k)
const mimeOf = (k: Kind) => KINDS.find((x) => x.value === k)!.mime

export default function UploadFilesTool() {
  const [kind, setKind] = useState<Kind>('pdf')
  const [size, setSize] = useState('5')
  const [unit, setUnit] = useState<SizeUnit>('MB')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [limit, setLimit] = useState('5')
  const [limitUnit, setLimitUnit] = useState<SizeUnit>('MB')
  const tricky = trickyFiles()

  const amount = Number(size)
  const bytes = Math.round(amount * UNIT_BYTES[unit])
  const sizeOk = size.trim() !== '' && Number.isFinite(amount) && amount >= 0 && bytes <= MAX_BYTES
  const limitN = Number(limit)
  const limitOk = limit.trim() !== '' && Number.isFinite(limitN) && limitN >= 0 && limitN * UNIT_BYTES[limitUnit] < MAX_BYTES
  const around = limitOk ? boundarySizes(limitN, limitUnit) : []

  const make = async (k: Kind, n: number, name: string) => {
    setBusy(true)
    setError('')
    try {
      const data = await makeOfSize(k, n)
      downloadBlob(name, data as Uint8Array<ArrayBuffer>, mimeOf(k))
      setStatus(
        data.length === n
          ? `Made ${name}: ${showSize(data.length)}.`
          : `Made ${name}: ${showSize(data.length)}. A valid ${KINDS.find((x) => x.value === k)!.label} cannot be exactly ${showSize(n)}; this is the closest possible.`,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The file could not be made.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        Files for testing upload rules: size limits, file types, damaged files and unusual names. They are made here and contain no real data.
      </p>

      <Section title="A file of an exact size">
        <Choice legend="Type" value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.value, label: k.label }))} />
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-32">
            <TextField label="Size" value={size} onChange={setSize} error={sizeOk ? undefined : `0 to ${MAX_BYTES / 1_048_576} MiB.`} />
          </div>
          <SelectField label="Unit" value={unit} onChange={(v) => setUnit(v as SizeUnit)} options={UNITS} />
          <Button loading={busy} disabled={!sizeOk} onClick={() => make(kind, bytes, `test-${bytes}-bytes.${ext(kind)}`)}>
            {busy ? 'Making…' : 'Make and download'}
          </Button>
        </div>
        {sizeOk && (
          <p className="text-sm">
            {showSize(bytes)}
            {bytes < minSize(kind) && ` · the smallest valid ${KINDS.find((x) => x.value === kind)!.label} here is ${showSize(minSize(kind))}`}
          </p>
        )}
        <p className="text-sm text-slate-600 dark:text-slate-300">
          PDF, PNG and JPEG files are valid and open normally; the extra size is padding inside the file (comments), so the visible content stays the same.
        </p>
        {status && <Notice tone="good">{status}</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
      </Section>

      <Section title="Sizes around a limit">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-32">
            <TextField label="Limit" value={limit} onChange={setLimit} error={limitOk ? undefined : 'Up to 200 MiB.'} />
          </div>
          <SelectField label="Limit unit" value={limitUnit} onChange={(v) => setLimitUnit(v as SizeUnit)} options={UNITS} />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          "5 MB" can mean 5,000,000 or 5,242,880 bytes, and systems differ, so both readings are listed. Ask which one the requirement means. Uses the type chosen above (
          {KINDS.find((x) => x.value === kind)!.label}).
        </p>
        {around.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Files around the limit</caption>
              <thead>
                <tr>
                  <th className={TH}>Case</th>
                  <th className={TH}>Size</th>
                  <th className={TH}>Expected</th>
                  <th className={TH}>
                    <span className="sr-only">Download</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {around.map((x) => (
                  <tr key={x.label} className={ROW}>
                    <td className={TD}>{x.label}</td>
                    <td className={TD + ' tabular-nums'}>{x.bytes.toLocaleString('en-US')} bytes</td>
                    <td className={TD}>{x.label.startsWith('1 byte over') ? 'Refuse with a clear message' : 'Accept'}</td>
                    <td className={TD}>
                      <Button
                        variant="secondary"
                        className="px-2 py-1"
                        disabled={busy}
                        aria-label={`Download ${x.label}`}
                        onClick={() => make(kind, x.bytes, `limit-${x.bytes}-bytes.${ext(kind)}`)}
                      >
                        Download
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Tricky files">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Tricky files</caption>
            <thead>
              <tr>
                <th className={TH}>Group</th>
                <th className={TH}>File name</th>
                <th className={TH}>What it tests</th>
                <th className={TH}>Expected</th>
                <th className={TH}>
                  <span className="sr-only">Download</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {tricky.map((f) => (
                <tr key={f.name} className={ROW}>
                  <td className={TD}>{f.group}</td>
                  <td className={TD + ' max-w-[16rem] font-mono break-all'}>{f.name.length > 60 ? f.name.slice(0, 40) + '…' + f.name.slice(-12) : f.name}</td>
                  <td className={TD}>{f.what}</td>
                  <td className={TD}>{f.expected}</td>
                  <td className={TD}>
                    <Button
                      variant="secondary"
                      className="px-2 py-1"
                      aria-label={`Download ${f.what}`}
                      onClick={async () => {
                        const data = await f.make()
                        downloadBlob(f.name, data as Uint8Array<ArrayBuffer>, f.mime)
                        setStatus(`Made ${f.name.length > 60 ? f.name.slice(0, 40) + '…' : f.name}: ${showSize(data.length)}.`)
                      }}
                    >
                      Download
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Notice>
          Chrome may warn before saving .exe and .svg files, ask to allow several downloads, or change characters in a name. Check the saved name before uploading. Names with
          / \ : &lt; &gt; cannot be saved by a browser at all: test those with Postman by setting the file name in the request.
        </Notice>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Test only systems you are allowed to test. The SVG only shows an alert if its script runs; the .exe file is a harmless PDF with that name.
        </p>
      </Section>
    </div>
  )
}
