import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { cleanHar, entryForTicket, filterEntries, parseHar, summarize } from '../src/lib/har'
import { filterLog, LEVELS, maskSecrets, parseLog, parseWhen, signature, topProblems } from '../src/lib/logView'
import { compareTables, suggestKey, toTable } from '../src/lib/tableCompare'
import { boundarySizes, crc32, makeCsv, makePdf, makePng, makeRandom, makeText, trickyFiles } from '../src/lib/uploadFiles'
import { readXlsx, serialToIso } from '../src/lib/xlsx'

const har = JSON.stringify({
  log: {
    creator: { name: 'WebInspector', version: '537.36' },
    entries: [
      { startedDateTime: '2026-12-19T00:00:00.000Z', time: 120, _resourceType: 'fetch', request: { method: 'POST', url: 'https://app.test/api/claims?access_token=abc&x=1', headers: [{ name: 'Authorization', value: 'Bearer xyz' }, { name: 'Accept', value: '*/*' }], postData: { text: '{"claim":"C-1","password":"p"}' }, cookies: [{ name: 's', value: 'v' }] }, response: { status: 500, statusText: 'Internal Server Error', headers: [{ name: 'Set-Cookie', value: 'sid=1' }], content: { mimeType: 'application/json; charset=utf-8', text: '{"error":"boom","token":"t"}' }, _transferSize: 300 }, timings: { wait: 100, receive: 20 } },
      { startedDateTime: '2026-12-19T00:00:01.000Z', time: 1500, _resourceType: 'fetch', request: { method: 'POST', url: 'https://app.test/api/claims?access_token=abc&x=1', headers: [], postData: { text: '{"claim":"C-1","password":"p"}' } }, response: { status: 200, content: { mimeType: 'application/json', text: '{}' }, bodySize: 2 } },
      { startedDateTime: '2026-12-19T00:00:02.000Z', time: 30, request: { method: 'GET', url: 'https://cdn.test/a.png', headers: [] }, response: { status: 0, content: { mimeType: 'image/png', text: 'iVBO', encoding: 'base64' } } },
    ],
  },
})

describe('HAR analyser', () => {
  it('reads entries, flags failed, slow and repeated requests', () => {
    const r = parseHar(har)
    if (!r.ok) throw new Error(r.error)
    const e = r.value.entries
    expect(e.map((x) => [x.method, x.status, x.host, x.mime, x.sameCount])).toEqual([
      ['POST', 500, 'app.test', 'application/json', 2],
      ['POST', 200, 'app.test', 'application/json', 2],
      ['GET', 0, 'cdn.test', 'image/png', 1],
    ])
    const s = summarize(e, 1000)
    expect([s.requests, s.failed, s.serverErrors, s.noResponse, s.slow, s.repeated, s.bytes, s.spanMs]).toEqual([3, 2, 1, 1, 1, 2, 302, 2500])
    expect(filterEntries(e, 'failed', 1000, '').length).toBe(2)
    expect(filterEntries(e, 'api', 1000, 'C-1').length).toBe(2)
    expect(parseHar('{"a":1}').ok).toBe(false)
    expect(parseHar('nope').ok).toBe(false)
  })

  it('hides secrets in ticket text and in the cleaned HAR', () => {
    const r = parseHar(har)
    if (!r.ok) throw new Error(r.error)
    const t = entryForTicket(r.value.entries[0], true)
    expect(t).toContain('Response: 500 Internal Server Error')
    expect(t).toContain('Sent 2 times')
    expect(t).not.toMatch(/abc|"p"|"t"/)
    expect(t).toContain('"claim":"C-1"')
    const clean = cleanHar(har, false)
    expect(clean).not.toMatch(/Bearer xyz|sid=1|access_token=abc|"password\\":\\"p/)
    const parsed = JSON.parse(clean)
    expect(parsed.log.entries[0].request.cookies).toEqual([])
    expect(JSON.parse(cleanHar(har, true)).log.entries[0].response.content.text).toBeUndefined()
  })
})

describe('table compare', () => {
  const a = toTable([['claim_id', 'amount', 'status'], ['C-1', '100.00', 'Approved'], ['C-2', '250', 'Pending'], ['C-3', '80', 'Denied']], true)
  const b = toTable([['Claim_ID ', 'amount', 'status', 'note'], ['C-2', '275', 'Approved', 'x'], ['C-1', '100', 'Approved', ''], ['C-4', '60', 'Pending', '']], true)

  it('matches rows by key regardless of order and reports changed cells', () => {
    expect(suggestKey(a, b)).toBe('claim_id')
    const c = compareTables(a, b, { keys: ['claim_id'], trim: true, ignoreCase: false, numeric: true, ignoreColumns: [] })
    expect(c.same).toBe(1)
    expect(c.changed).toEqual([{ key: 'C-2', changes: [{ column: 'amount', before: '250', after: '275' }, { column: 'status', before: 'Pending', after: 'Approved' }] }])
    expect(c.removed.map((r) => r.key)).toEqual(['C-3'])
    expect(c.added.map((r) => r.key)).toEqual(['C-4'])
    expect(c.onlyB).toEqual(['note'])
    const strict = compareTables(a, b, { keys: ['claim_id'], trim: true, ignoreCase: false, numeric: false, ignoreColumns: ['status'] })
    expect(strict.changed.map((r) => r.changes.map((x) => x.column))).toEqual([['amount'], ['amount']])
  })

  it('reports duplicate and empty keys, and falls back to row position', () => {
    const d = toTable([['id', 'v'], ['1', 'a'], ['1', 'b'], ['', 'c']], true)
    const c = compareTables(d, d, { keys: ['id'], trim: true, ignoreCase: false, numeric: false, ignoreColumns: [] })
    expect(c.duplicateKeysA).toEqual(['1'])
    expect(c.emptyKeysA).toBe(1)
    const pos = compareTables(a, b, { keys: [], trim: true, ignoreCase: false, numeric: true, ignoreColumns: [] })
    expect(pos.changed[0].key).toBe('row 1')
    expect(toTable([['x', 'x', '']], true).header).toEqual(['x', 'x (2)', 'Column 3'])
  })
})

// A tiny .xlsx built by hand (stored, not compressed) with a shared string, a number, a date and a boolean.
function zipStored(files: Record<string, string>, deflate = false): Uint8Array {
  const enc = new TextEncoder()
  const parts: number[] = []
  const central: number[] = []
  const le = (n: number, len: number) => Array.from({ length: len }, (_, i) => (n >>> (8 * i)) & 255)
  for (const [name, text] of Object.entries(files)) {
    const plain = enc.encode(text)
    const data = deflate ? new Uint8Array(deflateRawSync(plain)) : plain
    const method = deflate ? [8, 0] : [0, 0]
    const nm = enc.encode(name)
    const crc = crc32(plain)
    const offset = parts.length
    parts.push(...le(0x04034b50, 4), ...le(20, 2), 0, 0, ...method, 0, 0, 0, 0, ...le(crc, 4), ...le(data.length, 4), ...le(plain.length, 4), ...le(nm.length, 2), 0, 0, ...nm, ...data)
    central.push(...le(0x02014b50, 4), ...le(20, 2), ...le(20, 2), 0, 0, ...method, 0, 0, 0, 0, ...le(crc, 4), ...le(data.length, 4), ...le(plain.length, 4), ...le(nm.length, 2), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(offset, 4), ...nm)
  }
  const cdOffset = parts.length
  const n = Object.keys(files).length
  return new Uint8Array([...parts, ...central, ...le(0x06054b50, 4), 0, 0, 0, 0, ...le(n, 2), ...le(n, 2), ...le(central.length, 4), ...le(cdOffset, 4), 0, 0])
}

describe('xlsx reader', () => {
  it('reads strings, numbers, dates and booleans from the first sheet', async () => {
    const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
    const files = {
      'xl/workbook.xml': `<workbook ${ns} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Claims" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="x"/></Relationships>',
      'xl/sharedStrings.xml': `<sst ${ns}><si><t>claim_id</t></si><si><t>date</t></si><si><r><t>C-</t></r><r><t>1</t></r></si></sst>`,
      'xl/styles.xml': `<styleSheet ${ns}><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
      'xl/worksheets/sheet1.xml': `<worksheet ${ns}><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" s="1"><v>46010</v></c><c r="D2" t="b"><v>1</v></c><c r="E2"><v>12.5</v></c></row></sheetData></worksheet>`,
    }
    const sheets = await readXlsx(zipStored(files))
    // Real Excel files are deflate-compressed: the same workbook compressed must read the same.
    expect((await readXlsx(zipStored(files, true)))[0].rows).toEqual(sheets[0].rows)
    expect(sheets[0].name).toBe('Claims')
    expect(sheets[0].rows).toEqual([['claim_id', 'date'], ['C-1', '2025-12-19', '', 'TRUE', '12.5']])
    expect(serialToIso(45000.5)).toBe('2023-03-15 12:00:00')
    await expect(readXlsx(new Uint8Array([1, 2, 3]))).rejects.toThrow('not a zip file')
  })
})

describe('log viewer', () => {
  const log = `2026-12-19 08:00:01,120 INFO  GET /a 200
2026-12-19 08:00:03,455 ERROR Price failed for claim C-1002 request=7f3a9c
java.lang.NullPointerException: price is null
\tat app.PriceService.lookup(PriceService.java:42)
2026-12-19T08:00:05Z [warn] slow 1830 ms
{"level":"error","time":"2026-12-19T08:00:06Z","msg":"Price failed for claim C-1003 request=91bd02"}
2026-12-19 08:00:07 DEBUG Authorization: Bearer abcdef123456 password=Secret1 "token": "x"`

  it('keeps stack traces with their entry and reads level and time', () => {
    const e = parseLog(log)
    expect(e.map((x) => [x.line, x.level, x.more.length])).toEqual([
      [1, 'INFO', 0],
      [2, 'ERROR', 2],
      [5, 'WARN', 0],
      [6, 'ERROR', 0],
      [7, 'DEBUG', 0],
    ])
    expect(e[2].time).toBe(Date.parse('2026-12-19T08:00:05Z'))
    expect(e[3].message).toBe('Price failed for claim C-1003 request=91bd02')
    expect(parseLog('plain\nlines\nonly').length).toBe(3)
  })

  it('filters, groups repeated errors and hides secrets', () => {
    const e = parseLog(log)
    const all = new Set([...LEVELS, '' as const])
    expect(filterLog(e, { levels: all, search: 'NullPointer', regex: false, onlyTraces: false, from: null, to: null }).shown.map((x) => x.line)).toEqual([2])
    expect(filterLog(e, { levels: new Set(['ERROR' as const]), search: '', regex: false, onlyTraces: true, from: null, to: null }).shown.length).toBe(1)
    expect(filterLog(e, { levels: all, search: '(', regex: true, onlyTraces: false, from: null, to: null }).error).toMatch(/Pattern error/)
    const top = topProblems(e)
    expect(top[0].count).toBe(2)
    expect(signature(e[1])).toBe(signature(e[3]))
    const masked = maskSecrets(e[4].message)
    expect(masked).not.toMatch(/abcdef123456|Secret1|"x"/)
    expect(parseWhen('2026-12-19 08:00')).toBe(Date.parse('2026-12-19T08:00:00'))
    expect(parseWhen('19/12/2026')).toBe('bad')
  })
})

describe('upload test files', () => {
  it('makes valid PNG and PDF files of an exact size', () => {
    for (const size of [0, 500, 1000, 70_000]) {
      const png = makePng(1, 1, size)
      expect(png.length).toBe(Math.max(size, makePng().length))
      expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
      const pdf = makePdf(size)
      expect(pdf.length).toBe(Math.max(size, makePdf().length))
      const text = new TextDecoder('latin1').decode(pdf)
      expect(text.startsWith('%PDF-1.4')).toBe(true)
      // every xref offset points at "N 0 obj"
      const offsets = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]))
      offsets.forEach((o, i) => expect(text.slice(o, o + 7)).toBe(`${i + 1} 0 obj`))
      expect(text.slice(Number(/startxref\n(\d+)/.exec(text)![1]), Number(/startxref\n(\d+)/.exec(text)![1]) + 4)).toBe('xref')
    }
    expect(makeText(37).length).toBe(37)
    expect(makeText(1_500_000).length).toBe(1_500_000)
    expect(makeRandom(70_000).length).toBe(70_000)
    expect(makeCsv(3).split('\n').length).toBe(5)
  })

  it('gives sizes around a limit in both meanings of MB', () => {
    expect(boundarySizes(5, 'MB').map((x) => x.bytes)).toEqual([4_999_999, 5_000_000, 5_000_001, 5_242_879, 5_242_880, 5_242_881])
    expect(boundarySizes(0, 'B').map((x) => x.bytes)).toEqual([0, 1])
  })

  it('lists tricky files that can all be made', async () => {
    const files = trickyFiles()
    expect(files.length).toBeGreaterThan(15)
    for (const f of files) expect(ArrayBuffer.isView(await f.make())).toBe(true)
    expect(new TextEncoder().encode(files.find((f) => f.what.startsWith('255'))!.name).length).toBe(255)
    expect((await files.find((f) => f.name === 'empty.pdf')!.make()).length).toBe(0)
  })
})
