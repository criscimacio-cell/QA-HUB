import { useMemo, useState } from 'react'
import Button from '../../components/Button'
import { TextField } from '../../components/Field'
import Notice from '../../components/Notice'
import { copyText } from '../../lib/format'
import { syntheticPatients, toCsv } from '../../lib/tools'

export function Output({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="font-medium">{label}</span>
        <Button
          variant="secondary"
          className="px-2 py-1"
          onClick={async () => {
            await copyText(value)
            setCopied(true)
          }}
        >
          {copied ? 'Copied' : `Copy ${label.toLowerCase()}`}
        </Button>
      </div>
      <pre aria-label={label} className="mt-1 max-h-96 overflow-auto rounded bg-slate-100 p-3 text-sm dark:bg-slate-950">
        {value}
      </pre>
    </div>
  )
}

export function SyntheticTool() {
  const [count, setCount] = useState('20')
  const [seed, setSeed] = useState('1')
  const rows = useMemo(() => syntheticPatients(Number(count) || 1, Number(seed) || 1), [count, seed])
  const csv = toCsv([Object.keys(rows[0]), ...rows.map((r) => Object.values(r))])
  return (
    <div className="space-y-3">
      <Notice>
        Invented test patients (names start with “Test Patient”, IDs with TEST-). The first rows are edge cases: a leap-day
        birth date, an apostrophe and accent in the name, no plan, and a birth date of today.
      </Notice>
      <div className="grid max-w-md grid-cols-2 gap-3">
        <TextField label="How many (max 1000)" value={count} onChange={setCount} />
        <TextField label="Seed" value={seed} onChange={setSeed} help="Same seed, same data." />
      </div>
      <Output label="CSV" value={csv} />
    </div>
  )
}

