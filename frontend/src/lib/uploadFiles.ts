// Upload test files: valid files of an exact size, plus tricky files (empty, wrong extension, damaged, odd names).
// Built in the browser; nothing is sent anywhere.
import { counterString } from './testDesign'

export const MAX_BYTES = 200 * 1024 * 1024

// ---- helpers -------------------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

const ascii = (s: string) => new TextEncoder().encode(s)
const be32 = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])

function chunk(type: string, data: Uint8Array): Uint8Array {
  const td = concat([ascii(type), data])
  return concat([be32(data.length), td, be32(crc32(td))])
}

function adler32(b: Uint8Array): number {
  let a = 1
  let s = 0
  for (const x of b) {
    a = (a + x) % 65521
    s = (s + a) % 65521
  }
  return ((s << 16) | a) >>> 0
}

/** zlib stream with uncompressed ("stored") deflate blocks: valid without a compression library. */
function zlibStored(raw: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array([0x78, 0x01])]
  for (let i = 0; i === 0 || i < raw.length; i += 65535) {
    const block = raw.subarray(i, i + 65535)
    const last = i + 65535 >= raw.length ? 1 : 0
    parts.push(new Uint8Array([last, block.length & 255, block.length >>> 8, ~block.length & 255, (~block.length >>> 8) & 255]), block)
  }
  parts.push(be32(adler32(raw)))
  return concat(parts)
}

// ---- PNG -------------------------------------------------------------------------------------------

const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

/** A valid PNG (solid colour). `stated` overrides the size written in the header (for "huge dimensions" tests). */
export function makePng(width = 1, height = 1, padTo = 0, stated?: { width: number; height: number }): Uint8Array {
  const ihdr = new Uint8Array(13)
  ihdr.set(be32(stated?.width ?? width), 0)
  ihdr.set(be32(stated?.height ?? height), 4)
  ihdr.set([8, 2, 0, 0, 0], 8) // 8-bit RGB
  const raw = new Uint8Array(height * (1 + width * 3))
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 3)
    for (let x = 0; x < width; x++) raw.set([45, 107, 76], row + 1 + x * 3)
  }
  const head = concat([PNG_SIG, chunk('IHDR', ihdr), chunk('IDAT', zlibStored(raw))])
  const end = chunk('IEND', new Uint8Array(0))
  const base = head.length + end.length
  const parts = [head]
  let need = padTo - base
  // Each tEXt chunk costs 12 bytes of framing plus the "Comment\0" keyword (8).
  const MAX = 1 << 24
  while (need >= 20) {
    // Keep at least 20 bytes for the last chunk so the total comes out exact.
    const n = need - 20 > MAX ? Math.min(MAX, need - 40) : need - 20
    parts.push(chunk('tEXt', concat([ascii('Comment\0'), new Uint8Array(n).fill(0x2e)])))
    need -= n + 20
  }
  parts.push(end)
  return concat(parts)
}

export const pngMinSize = () => makePng().length

// ---- PDF -------------------------------------------------------------------------------------------

/** A valid one-page PDF. Padding goes in comment lines before the first object, so all offsets stay right. */
export function makePdf(padTo = 0, label = 'QA Companion test file'): Uint8Array {
  const build = (pad: number) => {
    const header = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n'
    let padding = ''
    let left = pad
    while (left > 0) {
      const n = Math.min(left, 80)
      padding += n === 1 ? '\n' : '%' + '.'.repeat(n - 2) + '\n'
      left -= n
    }
    const text = label.replace(/[()\\]/g, '')
    const stream = `BT /F1 18 Tf 72 720 Td (${text}) Tj ET`
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]
    let body = ''
    const offsets: number[] = []
    // Header bytes: the 4 high characters are 1 byte each in Latin-1.
    let pos = header.length + padding.length
    for (let i = 0; i < objs.length; i++) {
      offsets.push(pos)
      const o = `${i + 1} 0 obj\n${objs[i]}\nendobj\n`
      body += o
      pos += o.length
    }
    const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')
    const trailer = `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`
    const all = header + padding + body + xref + trailer
    return Uint8Array.from(all, (c) => c.charCodeAt(0) & 0xff)
  }
  const base = build(0)
  if (padTo <= base.length) return base
  // The startxref number grows with padding; adjust once more if its digit count changed.
  let out = build(padTo - base.length)
  if (out.length !== padTo) out = build(padTo - base.length - (out.length - padTo))
  return out
}

export const pdfMinSize = () => makePdf().length

// ---- JPEG (needs a canvas, so browser only) -------------------------------------------------------

export async function makeJpeg(padTo = 0): Promise<Uint8Array> {
  const c = document.createElement('canvas')
  c.width = 8
  c.height = 8
  const g = c.getContext('2d')
  if (!g) throw new Error('This browser cannot draw images.')
  g.fillStyle = '#2d6b4c'
  g.fillRect(0, 0, 8, 8)
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.9))
  if (!blob) throw new Error('This browser cannot make JPEG files.')
  const base = new Uint8Array(await blob.arrayBuffer())
  let need = padTo - base.length
  if (need < 4) return base
  // COM (comment) segments right after SOI: FF FE, 2-byte length (includes itself), up to 65533 data bytes.
  const segs: Uint8Array[] = []
  while (need >= 4) {
    const n = Math.min(need - 4, 65533)
    const s = new Uint8Array(4 + n).fill(0x2e)
    s.set([0xff, 0xfe, (n + 2) >>> 8, (n + 2) & 255])
    segs.push(s)
    need -= n + 4
  }
  return concat([base.subarray(0, 2), ...segs, base.subarray(2)])
}

// ---- Other kinds ----------------------------------------------------------------------------------

/** ASCII text of exactly `size` bytes: a counter string (*3*5*7*10*…) for the first million, then dots. */
export function makeText(size: number): Uint8Array {
  const b = new Uint8Array(size).fill(0x2e)
  b.set(ascii(counterString(Math.min(size, 1_000_000))))
  return b
}

export function makeRandom(size: number): Uint8Array {
  const b = new Uint8Array(size)
  for (let i = 0; i < size; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(size, i + 65536)))
  return b
}

export function makeCsv(rows: number): string {
  const lines = ['id,name,amount,service_date']
  for (let i = 1; i <= rows; i++) lines.push(`${i},Test Patient ${i},${(i % 97) * 10}.00,2026-01-${String((i % 28) + 1).padStart(2, '0')}`)
  return lines.join('\n') + '\n'
}

export type Kind = 'txt' | 'pdf' | 'png' | 'jpg' | 'bin'

export const KINDS: { value: Kind; label: string; mime: string }[] = [
  { value: 'pdf', label: 'PDF', mime: 'application/pdf' },
  { value: 'png', label: 'PNG', mime: 'image/png' },
  { value: 'jpg', label: 'JPEG', mime: 'image/jpeg' },
  { value: 'txt', label: 'Text', mime: 'text/plain' },
  { value: 'bin', label: 'Random bytes', mime: 'application/octet-stream' },
]

/** Smallest file of this kind (JPEG depends on the browser's encoder: 0 here, checked after making it). */
export function minSize(kind: Kind): number {
  return kind === 'pdf' ? pdfMinSize() : kind === 'png' ? pngMinSize() : 0
}

export async function makeOfSize(kind: Kind, size: number): Promise<Uint8Array> {
  if (kind === 'pdf') return makePdf(size)
  if (kind === 'png') return makePng(1, 1, size)
  if (kind === 'jpg') return makeJpeg(size)
  if (kind === 'txt') return makeText(size)
  return makeRandom(size)
}

export type SizeUnit = 'B' | 'KB' | 'KiB' | 'MB' | 'MiB'
export const UNIT_BYTES: Record<SizeUnit, number> = { B: 1, KB: 1000, KiB: 1024, MB: 1_000_000, MiB: 1_048_576 }

/** Sizes around a limit. "5 MB" is ambiguous (5,000,000 or 5,242,880 bytes), so both readings are offered for MB/KB. */
export function boundarySizes(limit: number, unit: SizeUnit): { label: string; bytes: number }[] {
  const readings: { name: string; bytes: number }[] =
    unit === 'MB' || unit === 'MiB'
      ? [
          { name: `${limit} MB = ${limit * 1_000_000} bytes`, bytes: limit * 1_000_000 },
          { name: `${limit} MiB = ${limit * 1_048_576} bytes`, bytes: limit * 1_048_576 },
        ]
      : unit === 'KB' || unit === 'KiB'
        ? [
            { name: `${limit} KB = ${limit * 1000} bytes`, bytes: limit * 1000 },
            { name: `${limit} KiB = ${limit * 1024} bytes`, bytes: limit * 1024 },
          ]
        : [{ name: `${limit} bytes`, bytes: limit }]
  return readings.flatMap((r) =>
    [
      { label: `1 byte under (${r.name})`, bytes: Math.round(r.bytes) - 1 },
      { label: `Exactly the limit (${r.name})`, bytes: Math.round(r.bytes) },
      { label: `1 byte over (${r.name})`, bytes: Math.round(r.bytes) + 1 },
    ].filter((x) => x.bytes >= 0),
  )
}

export const showSize = (n: number) =>
  n < 1000 ? `${n} bytes` : n < 1_000_000 ? `${(n / 1000).toFixed(2)} KB (${n.toLocaleString('en-US')} bytes)` : `${(n / 1_000_000).toFixed(2)} MB (${n.toLocaleString('en-US')} bytes)`

// ---- Tricky files ---------------------------------------------------------------------------------

export interface Tricky {
  group: string
  name: string
  what: string
  expected: string
  mime: string
  make: () => Promise<Uint8Array> | Uint8Array
}

const utf16le = (s: string) => {
  const b = new Uint8Array(2 + s.length * 2)
  b.set([0xff, 0xfe])
  for (let i = 0; i < s.length; i++) {
    b[2 + i * 2] = s.charCodeAt(i) & 255
    b[3 + i * 2] = s.charCodeAt(i) >>> 8
  }
  return b
}

function longName(ext: string, bytes = 255) {
  return counterString(bytes - ext.length) + ext
}

export function trickyFiles(): Tricky[] {
  const csv = 'id,name,amount\n1,Ana Cruz,100.00\n2,Peña Reyes,250.50\n'
  const pdf = () => makePdf()
  const damagedPng = () => {
    const p = makePng(4, 4)
    p[p.length - 20] ^= 0xff // flip bytes inside IDAT so its checksum no longer matches
    return p
  }
  return [
    { group: 'Empty and size', name: 'empty.pdf', what: '0-byte file with a .pdf name', expected: 'Refuse with a clear message', mime: 'application/pdf', make: () => new Uint8Array(0) },
    { group: 'Empty and size', name: 'one-byte.txt', what: '1-byte text file', expected: 'Accept or refuse by the rule', mime: 'text/plain', make: () => ascii('x') },
    { group: 'Wrong type', name: 'really-a-pdf.jpg', what: 'A PDF named .jpg', expected: 'Refuse (content does not match the name) or treat as PDF', mime: 'image/jpeg', make: pdf },
    { group: 'Wrong type', name: 'really-a-png.pdf', what: 'A PNG named .pdf', expected: 'Refuse, or show a clear error when opened', mime: 'application/pdf', make: () => makePng(4, 4) },
    { group: 'Wrong type', name: 'plain-text.png', what: 'Text named .png', expected: 'Refuse', mime: 'image/png', make: () => ascii('This is not an image.\n') },
    { group: 'Wrong type', name: 'report.pdf.exe', what: 'Double extension ending in .exe (the content is a harmless PDF)', expected: 'Refuse by the last extension', mime: 'application/octet-stream', make: pdf },
    { group: 'Wrong type', name: 'no-extension', what: 'A PDF with no extension', expected: 'Refuse, or detect the type from the content', mime: 'application/octet-stream', make: pdf },
    { group: 'Wrong type', name: 'REPORT.PDF', what: 'Upper-case extension', expected: 'Accept like .pdf', mime: 'application/pdf', make: pdf },
    { group: 'Damaged', name: 'cut-off.pdf', what: 'A PDF cut off halfway', expected: 'Refuse or show a clear error, never a crash', mime: 'application/pdf', make: () => makePdf().slice(0, 300) },
    { group: 'Damaged', name: 'damaged.png', what: 'PNG with broken image data (checksum fails)', expected: 'Refuse or show a clear error', mime: 'image/png', make: damagedPng },
    {
      group: 'Damaged',
      name: 'huge-dimensions.png',
      what: 'PNG whose header claims 30000 × 30000 pixels (the data is tiny)',
      expected: 'Refuse; the server must not try to allocate the full image',
      mime: 'image/png',
      make: () => makePng(1, 1, 0, { width: 30000, height: 30000 }),
    },
    { group: 'Names', name: 'Résumé ñ 😀.pdf', what: 'Accents, ñ and an emoji in the name', expected: 'Accept; the name shows correctly afterwards', mime: 'application/pdf', make: pdf },
    { group: 'Names', name: 'test file (1) #2 & 50% +x.pdf', what: 'Spaces and symbols that break URLs', expected: 'Accept; downloading it back works', mime: 'application/pdf', make: pdf },
    { group: 'Names', name: '.hidden.pdf', what: 'Name starting with a dot', expected: 'Accept or refuse by the rule, consistently', mime: 'application/pdf', make: pdf },
    { group: 'Names', name: longName('.pdf'), what: '255-character name (the usual file system limit)', expected: 'Accept, or refuse with a clear message', mime: 'application/pdf', make: pdf },
    { group: 'Content', name: 'utf8-bom.csv', what: 'CSV starting with a UTF-8 byte order mark (Excel saves this)', expected: 'First column name read without stray characters', mime: 'text/csv', make: () => concat([new Uint8Array([0xef, 0xbb, 0xbf]), ascii(csv)]) },
    { group: 'Content', name: 'utf16.csv', what: 'CSV saved as UTF-16 (Excel "Unicode text")', expected: 'Read correctly, or refused with a clear message', mime: 'text/csv', make: () => utf16le(csv) },
    { group: 'Content', name: 'semicolons.csv', what: 'CSV using ; as the separator', expected: 'Read correctly, or refused with a clear message', mime: 'text/csv', make: () => ascii(csv.replace(/,/g, ';')) },
    { group: 'Content', name: 'crlf.csv', what: 'CSV with Windows line endings', expected: 'Same result as the LF file', mime: 'text/csv', make: () => ascii(csv.replace(/\n/g, '\r\n')) },
    {
      group: 'Content',
      name: 'formula-cells.csv',
      what: 'Cells starting with = + - @ (harmless formulas)',
      expected: 'Stored as text; exports must not run them in Excel',
      mime: 'text/csv',
      make: () => ascii('id,name,note\n1,=1+1,+2\n2,-3,@SUM(1;1)\n'),
    },
    { group: 'Content', name: '10000-rows.csv', what: 'CSV with 10,000 rows', expected: 'Imports within the time the requirement allows', mime: 'text/csv', make: () => ascii(makeCsv(10_000)) },
    {
      group: 'Content',
      name: 'script.svg',
      what: 'SVG with a script inside (shows an alert if it runs)',
      expected: 'Refuse SVG, or serve it so the script never runs',
      mime: 'image/svg+xml',
      make: () =>
        ascii(
          '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40"><script>alert("QA test: the script in this SVG ran")</script><text x="4" y="24">QA test SVG</text></svg>\n',
        ),
    },
  ]
}
