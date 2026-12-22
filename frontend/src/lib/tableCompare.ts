// Table compare: two exports (CSV or Excel) matched by key columns: rows added, removed and the cells that changed.

export interface Table {
  header: string[]
  rows: string[][]
}

export interface CompareOptions {
  /** Column names (from table A) that identify a row. Empty = compare by row position. */
  keys: string[]
  trim: boolean
  ignoreCase: boolean
  /** Treat 1, 1.0 and 1.00 as equal. */
  numeric: boolean
  ignoreColumns: string[]
}

export interface CellChange {
  column: string
  before: string
  after: string
}

export interface ChangedRow {
  key: string
  changes: CellChange[]
}

export interface Comparison {
  common: string[]
  onlyA: string[]
  onlyB: string[]
  removed: { key: string; row: string[] }[]
  added: { key: string; row: string[] }[]
  changed: ChangedRow[]
  same: number
  changedCells: number
  duplicateKeysA: string[]
  duplicateKeysB: string[]
  emptyKeysA: number
  emptyKeysB: number
}

const norm = (s: string) => s.trim().toLowerCase()

/** Header row + data rows; makes blank or repeated header names unique. */
export function toTable(rows: string[][], hasHeader: boolean): Table {
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0)
  const raw = hasHeader ? (rows[0] ?? []) : []
  const seen = new Map<string, number>()
  const header = Array.from({ length: width }, (_, i) => {
    let name = (raw[i] ?? '').trim() || `Column ${i + 1}`
    const n = seen.get(norm(name)) ?? 0
    seen.set(norm(name), n + 1)
    if (n) name = `${name} (${n + 1})`
    return name
  })
  const data = (hasHeader ? rows.slice(1) : rows).filter((r) => r.some((c) => c.trim() !== ''))
  return { header, rows: data.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')) }
}

export function sameValue(a: string, b: string, o: Pick<CompareOptions, 'trim' | 'ignoreCase' | 'numeric'>): boolean {
  let x = a
  let y = b
  if (o.trim) {
    x = x.trim()
    y = y.trim()
  }
  if (x === y) return true
  if (o.ignoreCase && x.toLowerCase() === y.toLowerCase()) return true
  if (o.numeric && /^-?\d+(\.\d+)?$/.test(x.trim()) && /^-?\d+(\.\d+)?$/.test(y.trim())) return Number(x) === Number(y)
  return false
}

/** A column that looks like an ID: unique and filled in both tables, preferring names like id, no, code. */
export function suggestKey(a: Table, b: Table): string | null {
  const bCols = new Map(b.header.map((h, i) => [norm(h), i]))
  const candidates = a.header
    .map((h, i) => ({ h, i, j: bCols.get(norm(h)) }))
    .filter((c) => c.j !== undefined)
    .filter((c) => {
      const unique = (t: Table, idx: number) => {
        const vals = t.rows.map((r) => r[idx].trim())
        return vals.every((v) => v !== '') && new Set(vals).size === vals.length
      }
      return unique(a, c.i) && unique(b, c.j!)
    })
  const named = candidates.find((c) => /(^|[^a-z])(id|no|nr|number|code|key|ref)([^a-z]|$)/i.test(c.h))
  return (named ?? candidates[0])?.h ?? null
}

export function compareTables(a: Table, b: Table, o: CompareOptions): Comparison {
  const bIdx = new Map(b.header.map((h, i) => [norm(h), i]))
  const ignored = new Set(o.ignoreColumns.map(norm))
  const common = a.header.filter((h) => bIdx.has(norm(h)))
  const onlyA = a.header.filter((h) => !bIdx.has(norm(h)))
  const aNames = new Set(a.header.map(norm))
  const onlyB = b.header.filter((h) => !aNames.has(norm(h)))
  const keyCols = o.keys.filter((k) => common.includes(k))
  const keyNorm = (s: string) => {
    let v = o.trim ? s.trim() : s
    if (o.ignoreCase) v = v.toLowerCase()
    if (o.numeric && /^-?\d+(\.\d+)?$/.test(v)) v = String(Number(v))
    return v
  }
  const keyOf = (row: string[], pos: number, idx: (h: string) => number) =>
    keyCols.length ? keyCols.map((k) => row[idx(k)] ?? '').join(' | ') : `row ${pos + 1}`
  const aCol = (h: string) => a.header.indexOf(h)
  const bCol = (h: string) => bIdx.get(norm(h)) ?? -1

  const index = (t: Table, idx: (h: string) => number) => {
    const map = new Map<string, { key: string; row: string[] }>()
    const dups = new Set<string>()
    let empty = 0
    t.rows.forEach((row, pos) => {
      const shown = keyOf(row, pos, idx)
      if (keyCols.length && keyCols.every((k) => (row[idx(k)] ?? '').trim() === '')) empty++
      const k = keyCols.length ? keyNorm(shown) : shown
      if (map.has(k)) dups.add(shown)
      else map.set(k, { key: shown, row })
    })
    return { map, dups: [...dups], empty }
  }
  const A = index(a, aCol)
  const B = index(b, bCol)

  const compared = common.filter((h) => !ignored.has(norm(h)) && !keyCols.includes(h))
  const removed: Comparison['removed'] = []
  const changed: ChangedRow[] = []
  let same = 0
  let changedCells = 0
  for (const [k, ra] of A.map) {
    const rb = B.map.get(k)
    if (!rb) {
      removed.push(ra)
      continue
    }
    const changes: CellChange[] = []
    for (const h of compared) {
      const before = ra.row[aCol(h)] ?? ''
      const after = rb.row[bCol(h)] ?? ''
      if (!sameValue(before, after, o)) changes.push({ column: h, before, after })
    }
    if (changes.length) {
      changed.push({ key: ra.key, changes })
      changedCells += changes.length
    } else same++
  }
  const added = [...B.map.entries()].filter(([k]) => !A.map.has(k)).map(([, v]) => v)
  return {
    common,
    onlyA,
    onlyB,
    removed,
    added,
    changed,
    same,
    changedCells,
    duplicateKeysA: A.dups,
    duplicateKeysB: B.dups,
    emptyKeysA: A.empty,
    emptyKeysB: B.empty,
  }
}

/** All differences as rows for CSV: Change, Key, Column, A, B. */
export function differenceRows(c: Comparison, a: Table, b: Table): string[][] {
  const out: string[][] = [['Change', 'Key', 'Column', 'A (before)', 'B (after)']]
  for (const r of c.changed) for (const x of r.changes) out.push(['Changed', r.key, x.column, x.before, x.after])
  for (const r of c.removed) out.push(['Only in A', r.key, '', a.header.map((h, i) => `${h}=${r.row[i]}`).join('; '), ''])
  for (const r of c.added) out.push(['Only in B', r.key, '', '', b.header.map((h, i) => `${h}=${r.row[i]}`).join('; ')])
  return out
}
