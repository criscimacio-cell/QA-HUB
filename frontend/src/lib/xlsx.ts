// Minimal .xlsx reader for the browser: unzips with the built-in DecompressionStream and reads cell values.
// Handles shared, inline and formula-result strings, numbers, booleans, errors and dates (by number format).
// Formulas are not recalculated: the value Excel last saved is used.

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8)
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0

interface ZipEntry {
  name: string
  method: number
  size: number
  offset: number
}

function zipEntries(b: Uint8Array): Map<string, ZipEntry> {
  let eocd = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) {
    if (u32(b, i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('not a zip file')
  const count = u16(b, eocd + 10)
  let p = u32(b, eocd + 16)
  const out = new Map<string, ZipEntry>()
  const dec = new TextDecoder()
  for (let i = 0; i < count; i++) {
    if (u32(b, p) !== 0x02014b50) throw new Error('damaged zip directory')
    const method = u16(b, p + 10)
    const size = u32(b, p + 20)
    const nameLen = u16(b, p + 28)
    const extraLen = u16(b, p + 30)
    const commentLen = u16(b, p + 32)
    const local = u32(b, p + 42)
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen))
    const lNameLen = u16(b, local + 26)
    const lExtraLen = u16(b, local + 28)
    out.set(name, { name, method, size, offset: local + 30 + lNameLen + lExtraLen })
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

async function readEntry(b: Uint8Array, e: ZipEntry): Promise<string> {
  const data = b.subarray(e.offset, e.offset + e.size)
  if (e.method === 0) return new TextDecoder().decode(data)
  if (e.method !== 8) throw new Error(`unsupported compression in ${e.name}`)
  const source = new ReadableStream<BufferSource>({
    start(c) {
      c.enqueue(new Uint8Array(data))
      c.close()
    },
  })
  const stream = source.pipeThrough(new DecompressionStream('deflate-raw'))
  return await new Response(stream).text()
}

const xml = (text: string) => new DOMParser().parseFromString(text, 'application/xml')
const all = (n: Document | Element, tag: string) => Array.from(n.getElementsByTagNameNS('*', tag))
const textOf = (el: Element) => all(el, 't').map((t) => t.textContent ?? '').join('')

export interface Sheet {
  name: string
  rows: string[][]
}

const BUILTIN_DATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47])

/** Excel serial date (1900 system) to ISO text. Keeps the time when there is one. */
export function serialToIso(serial: number): string {
  const ms = Math.round((serial - 25569) * 86_400_000)
  const iso = new Date(ms).toISOString()
  return serial % 1 === 0 ? iso.slice(0, 10) : iso.slice(0, 19).replace('T', ' ')
}

function colIndex(ref: string): number {
  let n = 0
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export async function readXlsx(bytes: Uint8Array): Promise<Sheet[]> {
  const zip = zipEntries(bytes)
  const get = async (name: string) => {
    const e = zip.get(name)
    return e ? readEntry(bytes, e) : null
  }
  const wb = await get('xl/workbook.xml')
  if (!wb) throw new Error('no workbook inside (is this an .xlsx file?)')
  const rels = xml((await get('xl/_rels/workbook.xml.rels')) ?? '<Relationships/>')
  const target = new Map(all(rels, 'Relationship').map((r) => [r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '']))
  const shared = all(xml((await get('xl/sharedStrings.xml')) ?? '<sst/>'), 'si').map(textOf)

  const styles = xml((await get('xl/styles.xml')) ?? '<styleSheet/>')
  const customDate = new Set(
    all(styles, 'numFmt')
      .filter((f) => /[dmyhs]/i.test((f.getAttribute('formatCode') ?? '').replace(/"[^"]*"|\[[^\]]*\]/g, '')))
      .map((f) => Number(f.getAttribute('numFmtId'))),
  )
  const xfs = all(styles, 'cellXfs').flatMap((c) => Array.from(c.children).filter((x) => x.localName === 'xf'))
  const isDateStyle = xfs.map((x) => {
    const id = Number(x.getAttribute('numFmtId') ?? 0)
    return BUILTIN_DATE.has(id) || customDate.has(id)
  })

  const sheets: Sheet[] = []
  for (const s of all(xml(wb), 'sheet')) {
    const rid = s.getAttribute('r:id') ?? s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? ''
    let path = target.get(rid) ?? ''
    path = path.startsWith('/') ? path.slice(1) : 'xl/' + path.replace(/^\.\//, '')
    const text = await get(path)
    if (!text) continue
    const rows: string[][] = []
    for (const r of all(xml(text), 'row')) {
      const rowNo = Number(r.getAttribute('r') ?? rows.length + 1) - 1
      const row: string[] = []
      let next = 0
      for (const c of all(r, 'c')) {
        const ref = c.getAttribute('r')
        const ci = ref ? colIndex(ref) : next
        next = ci + 1
        const t = c.getAttribute('t') ?? 'n'
        const v = all(c, 'v')[0]?.textContent ?? ''
        let value = ''
        if (t === 's') value = shared[Number(v)] ?? ''
        else if (t === 'inlineStr') value = textOf(c)
        else if (t === 'b') value = v === '1' ? 'TRUE' : 'FALSE'
        else if (t === 'str' || t === 'e') value = v
        else if (v !== '') {
          const style = Number(c.getAttribute('s') ?? 0)
          value = isDateStyle[style] && Number.isFinite(Number(v)) ? serialToIso(Number(v)) : v
        }
        row[ci] = value
      }
      while (rows.length < rowNo) rows.push([])
      rows[rowNo] = Array.from(row, (x) => x ?? '')
    }
    sheets.push({ name: s.getAttribute('name') ?? `Sheet ${sheets.length + 1}`, rows })
  }
  return sheets
}
