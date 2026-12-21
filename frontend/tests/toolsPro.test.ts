import { describe, expect, it } from 'vitest'
import {
  base64ToBytes,
  bytesToBase64,
  cleanCurl,
  jsonErrorOffset,
  compareJsonWith,
  detectDelimiter,
  diffRows,
  differencesAsText,
  duplicateRowCount,
  fromHex,
  hashBytes,
  highlightPieces,
  htmlDecode,
  htmlEncode,
  inlineDiff,
  jsonError,
  jsonStats,
  markdownTable,
  matchChecksum,
  md5,
  parseDelimited,
  parseUrl,
  parseXml,
  profileColumns,
  queryJson,
  regexReplace,
  relativeTime,
  runRegex,
  serializeXml,
  sniffBytes,
  stringifyJson,
  tidyRequest,
  toHex,
  unifiedDiff,
  unwrapJsonString,
  verifyJwt,
  wallClockToEpoch,
  xmlStats,
  xmlToJson,
  xpathQuery,
} from '../src/lib/toolsPro'

const enc = (s: string) => new TextEncoder().encode(s)
const RS256_TOKEN = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJURVNULTEiLCJleHAiOjQxMDI0NDQ4MDB9.eq-b8_Lzi4C2jTdkAeoFbxaOeKGFDn1yRZ0EYF1W6lbsj8BquioQWPkHy3uke075HTkjc_lBLkIsBhp-ZZUS80TAy2ybRBfcGQyI6NZzDi4B1vZ-zd6UAA9U8lsVptp1jcqad6s7h4C0Yk3CR5gBRpl04Rgfoxw352gXWo5m7NunLUebzTqPsEZMbsRZiiSknCsxHXZYMJeEktDdb3AMotORWx0e27Gm_WjbO-CwSnMDwZ-fEFT1zVcFPxpXMMyXjApTaeenefVBlC9axf0odAwlPd2ngVzxMp_roapcnUZ7GWy4HrXKsN4YnPghk7yFXXKZG5S-P8MKYWN3IpjK-g'
const RS256_PUBLIC = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAz4Pq8wIEskBI624p+DeH
ld+CtqekT7TTguCZ9gWWRiPR/u6IxpPDRsKSLJzPSGjXv0zFGbIhvxe2d41M2IyH
knc7zYUVvkPhXSP0eEzxp9BNbFBrr4N3ntYSAztDDLI3Yj0fC1nL8+/+F1I5+1Ez
m5BuFrl/hdkrCqYAksLbiQWl7YsRlhuRwsXEXM1OE7xhLjtWcyWGGUt6w9qipK05
/5aG9T0ic11XBBhbko2NlFa+Six/N+QdpLt9r2WdgEqyxft+mC5nbNg7gYQcsuQY
UmLHBFkIu8yb84aPZn3aC0H90CaU9RpBgS8/acSimPkmLXY13huqZD4SMKwxdqgr
vQIDAQAB
-----END PUBLIC KEY-----`
const JWT_IO = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'

describe('JSON', () => {
  it('reports the line, column and a caret', () => {
    const text = '{\n  "a": 1,\n  "b": 2,,\n}'
    let err: unknown
    try {
      JSON.parse(text)
    } catch (e) {
      err = e
    }
    const info = jsonError(text, err)
    expect(info.line).toBe(3)
    expect(info.context).toContain('3 |   "b": 2,,')
    expect(info.context.split('\n').pop()).toMatch(/\^$/)
  })
  it('formats with tabs, sorts keys deeply and minifies', () => {
    expect(stringifyJson({ b: 1, a: { d: 1, c: 2 } }, 'tab', true)).toBe('{\n\t"a": {\n\t\t"c": 2,\n\t\t"d": 1\n\t},\n\t"b": 1\n}')
    expect(stringifyJson({ a: [1, 2] }, 'minify')).toBe('{"a":[1,2]}')
  })
  it('counts structure', () => {
    expect(jsonStats({ a: [1, { b: null }], c: 'x' })).toEqual({ objects: 2, arrays: 1, keys: 3, values: 3, depth: 3 })
  })
  it('queries paths', () => {
    const v = { items: [{ id: 1, tags: ['a'] }, { id: 2 }], 'odd key': { id: 3 } }
    expect(queryJson(v, '$.items[*].id')).toEqual({ ok: true, value: [{ path: '$.items[0].id', value: 1 }, { path: '$.items[1].id', value: 2 }] })
    expect(queryJson(v, '$..id').ok && (queryJson(v, '$..id') as { value: unknown[] }).value.length).toBe(3)
    expect(queryJson(v, '$.items[-1]')).toEqual({ ok: true, value: [{ path: '$.items[1]', value: { id: 2 } }] })
    expect(queryJson(v, '$["odd key"].id')).toEqual({ ok: true, value: [{ path: '$["odd key"].id', value: 3 }] })
    expect(queryJson(v, 'items').ok).toBe(false)
  })
  it('unwraps JSON that was stored as a string', () => {
    expect(unwrapJsonString('"{\\"a\\":1}"')).toEqual({ ok: true, value: '{\n  "a": 1\n}' })
    expect(unwrapJsonString('{"a":1}').ok).toBe(false)
  })
})

describe('JSON compare', () => {
  const o = { ignoreArrayOrder: false, ignoreKeys: [] as string[], looseTypes: false }
  it('finds added, removed, changed and type changes', () => {
    const d = compareJsonWith({ a: 1, b: 'x', c: [1, 2], t: 1 }, { a: 2, c: [1], d: true, t: '1' }, o)
    expect(d.map((x) => `${x.kind} ${x.path}`)).toEqual(['changed $.a', 'removed $.b', 'removed $.c[1]', 'added $.d', 'type $.t'])
    expect(differencesAsText(d)).toContain('~ $.a: 1 → 2')
  })
  it('can ignore array order, some keys, and number/string type', () => {
    expect(compareJsonWith([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 1 }], { ...o, ignoreArrayOrder: true })).toEqual([])
    expect(compareJsonWith([1, 2, 2], [2, 1, 3], { ...o, ignoreArrayOrder: true }).map((x) => x.kind)).toEqual(['removed', 'added'])
    expect(compareJsonWith({ a: 1, updatedAt: 'x' }, { a: 1, updatedAt: 'y' }, { ...o, ignoreKeys: ['updatedAt'] })).toEqual([])
    expect(compareJsonWith({ n: 1, b: true }, { n: '1', b: 'true' }, { ...o, looseTypes: true })).toEqual([])
  })
})

describe('XML', () => {
  const xml = '<?xml version="1.0"?><claims><claim id="1" status="DENIED"><amount>10</amount></claim><claim id="2"><amount>20</amount></claim></claims>'
  it('pretty prints and minifies', () => {
    const doc = parseXml(xml)
    if (!doc.ok) throw new Error(doc.error)
    expect(serializeXml(doc.value, '2', xml)).toBe(
      '<?xml version="1.0"?>\n<claims>\n  <claim id="1" status="DENIED">\n    <amount>10</amount>\n  </claim>\n  <claim id="2">\n    <amount>20</amount>\n  </claim>\n</claims>',
    )
    expect(serializeXml(doc.value, 'minify', xml)).toBe(xml)
    expect(xmlStats(doc.value)).toMatchObject({ elements: 5, attributes: 3, depth: 3, root: 'claims' })
  })
  it('runs XPath and converts to JSON', () => {
    const doc = parseXml(xml)
    if (!doc.ok) throw new Error(doc.error)
    expect(xpathQuery(doc.value, '//claim[@status="DENIED"]/amount/text()')).toEqual({ ok: true, value: ['10'] })
    expect(xpathQuery(doc.value, 'sum(//amount)')).toEqual({ ok: true, value: ['30'] })
    expect(xpathQuery(doc.value, '//[').ok).toBe(false)
    expect(xmlToJson(doc.value)).toEqual({
      claims: { claim: [{ '@id': '1', '@status': 'DENIED', amount: '10' }, { '@id': '2', amount: '20' }] },
    })
  })
  it('explains invalid XML', () => {
    expect(parseXml('<a><b></a>').ok).toBe(false)
  })
})

describe('JWT', () => {
  it('verifies an HS256 signature with the right secret only', async () => {
    expect(await verifyJwt(JWT_IO, 'your-256-bit-secret')).toMatchObject({ ok: true, valid: true })
    expect(await verifyJwt(JWT_IO, 'wrong')).toMatchObject({ ok: true, valid: false })
  })
  it('verifies an RS256 signature with a public key', async () => {
    expect(await verifyJwt(RS256_TOKEN, RS256_PUBLIC)).toMatchObject({ ok: true, valid: true })
    const tampered = RS256_TOKEN.replace(/\.([^.]+)\./, (_, p: string) => '.' + p.slice(0, -2) + (p.endsWith('A') ? 'B' : 'A') + p.slice(-1) + '.')
    expect(await verifyJwt(tampered, RS256_PUBLIC)).toMatchObject({ ok: true, valid: false })
    expect((await verifyJwt(RS256_TOKEN, 'not a pem')).ok).toBe(false)
  })
  it('says alg none is not signed', async () => {
    const none = btoa('{"alg":"none"}').replace(/=+$/, '') + '.' + btoa('{"a":1}').replace(/=+$/, '') + '.'
    expect(await verifyJwt(none, '')).toMatchObject({ ok: true, valid: false })
  })
  it('gives relative times', () => {
    expect(relativeTime(10_000 + 3 * 3600_000, 10_000)).toBe('in 3 hours')
    expect(relativeTime(0, 2 * 86400_000)).toBe('2 days ago')
  })
})

describe('Base64, URL, HTML, hex', () => {
  it('round-trips bytes, URL-safe and data URIs', () => {
    const b = Uint8Array.from([0xfb, 0xff, 0x00, 0x41])
    expect(bytesToBase64(b)).toBe('+/8AQQ==')
    expect(bytesToBase64(b, true)).toBe('-_8AQQ')
    const arr = (r: { ok: boolean; value?: Uint8Array }) => (r.ok ? Array.from(r.value!) : null)
    expect(arr(base64ToBytes('-_8AQQ'))).toEqual(Array.from(b))
    expect(arr(base64ToBytes('data:application/pdf;base64,JVBERi0='))).toEqual(Array.from(enc('%PDF-')))
    expect(base64ToBytes('not base64!').ok).toBe(false)
  })
  it('recognises file types from their first bytes', () => {
    expect(sniffBytes(enc('%PDF-1.7'))?.ext).toBe('pdf')
    expect(sniffBytes(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d]))?.ext).toBe('png')
    expect(sniffBytes(Uint8Array.from([0x50, 0x4b, 0x03, 0x04]))?.ext).toBe('zip')
    expect(sniffBytes(enc('hello'))).toBeNull()
  })
  it('splits a URL into parts and parameters', () => {
    const u = parseUrl('https://api.test:8443/v1/claims%20x?status=OPEN&id=1&id=2#top')
    expect(u).toEqual({
      ok: true,
      value: { protocol: 'https', host: 'api.test', port: '8443', path: '/v1/claims x', hash: '#top', params: [['status', 'OPEN'], ['id', '1'], ['id', '2']] },
    })
  })
  it('encodes and decodes HTML entities and hex', () => {
    expect(htmlEncode(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
    expect(htmlDecode('Ma&ntilde;o &#x1F600; &#65; &bogus;')).toBe('Maño 😀 A &bogus;')
    expect(toHex(enc('AZ'))).toBe('41 5a')
    const h = fromHex('0x41 5A')
    expect(h.ok && Array.from(h.value)).toEqual([0x41, 0x5a])
    expect(fromHex('4').ok).toBe(false)
  })
})

describe('hashes', () => {
  it('MD5 matches the RFC 1321 test values', () => {
    expect(md5(enc(''))).toBe('d41d8cd98f00b204e9800998ecf8427e')
    expect(md5(enc('abc'))).toBe('900150983cd24fb0d6963f7d28e17f72')
    expect(md5(enc('The quick brown fox jumps over the lazy dog'))).toBe('9e107d9d372bb6826bd81d3542a419d6')
    expect(md5(enc('a'.repeat(56)))).toBe('3b0c8ac703f828b04c6c197006d17218')
    expect(md5(enc('a'.repeat(100)))).toBe('36a92cc94a9e0fa21f625f8bfb007adf')
  })
  it('SHA and HMAC', async () => {
    expect(toHex(await hashBytes(enc('abc'), 'SHA-1'), '')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d')
    expect(toHex(await hashBytes(enc('The quick brown fox jumps over the lazy dog'), 'SHA-256', 'key'), '')).toBe(
      'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8',
    )
  })
  it('matches an expected checksum in hex (any case) or Base64', async () => {
    const r = { 'SHA-256': await hashBytes(enc('abc'), 'SHA-256'), MD5: await hashBytes(enc('abc'), 'MD5') }
    expect(matchChecksum('900150983CD24FB0D6963F7D28E17F72', r)).toBe('MD5')
    expect(matchChecksum(bytesToBase64(r['SHA-256']), r)).toBe('SHA-256')
    expect(matchChecksum('deadbeef', r)).toBe('')
    expect(matchChecksum('  ', r)).toBeNull()
  })
})

describe('text diff', () => {
  const o = { ignoreWhitespace: false, ignoreCase: false }
  it('pairs a removed and an added line as changed, with line numbers', () => {
    const r = diffRows('a\nb\nc', 'a\nB\nc\nd', o)
    if (!r.ok) throw new Error(r.error)
    expect(r.value.map((x) => [x.kind, x.leftNo, x.rightNo])).toEqual([
      ['same', 1, 1],
      ['changed', 2, 2],
      ['same', 3, 3],
      ['added', null, 4],
    ])
    expect(unifiedDiff(r.value)).toBe('  a\n- b\n+ B\n  c\n+ d')
  })
  it('can ignore case and whitespace', () => {
    const r = diffRows('Total:   10', 'total: 10', { ignoreWhitespace: true, ignoreCase: true })
    expect(r.ok && r.value[0].kind).toBe('same')
  })
  it('marks the changed words inside a line', () => {
    const d = inlineDiff('Amount is 100.00 PHP', 'Amount is 150.00 PHP')
    expect(d.left.filter((s) => s.changed).map((s) => s.text)).toEqual(['100'])
    expect(d.right.filter((s) => s.changed).map((s) => s.text)).toEqual(['150'])
  })
})

describe('regex', () => {
  it('lists matches with named groups, or only the first without g', () => {
    const r = runRegex('(?<y>\\d{4})-(\\d{2})', 'g', 'from 2026-01 to 2027-12')
    expect(r).toEqual({
      ok: true,
      value: [
        { index: 5, text: '2026-01', groups: [{ name: '1 (y)', value: '2026' }, { name: '2', value: '01' }] },
        { index: 16, text: '2027-12', groups: [{ name: '1 (y)', value: '2027' }, { name: '2', value: '12' }] },
      ],
    })
    expect(runRegex('\\d', '', 'a1b2').ok && (runRegex('\\d', '', 'a1b2') as { value: unknown[] }).value.length).toBe(1)
    expect(runRegex('(', 'g', 'x').ok).toBe(false)
  })
  it('replaces with groups and highlights pieces', () => {
    expect(regexReplace('(\\d{4})-(\\d{2})-(\\d{2})', 'g', '2026-12-19', '$3/$2/$1')).toEqual({ ok: true, value: '19/12/2026' })
    const hits = runRegex('b+', 'g', 'abbcb')
    expect(hits.ok && highlightPieces('abbcb', hits.value)).toEqual([
      { text: 'a', hit: null },
      { text: 'bb', hit: 0 },
      { text: 'c', hit: null },
      { text: 'b', hit: 1 },
    ])
  })
})

describe('CSV', () => {
  it('detects the delimiter', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';')
    expect(detectDelimiter('a\tb\n1\t2')).toBe('\t')
    expect(detectDelimiter('a,b\n"1,5",2')).toBe(',')
    expect(detectDelimiter('a|b|c\n1|2|3')).toBe('|')
  })
  it('parses quotes and profiles columns', () => {
    const rows = parseDelimited('id;name;amount\n1;"Dela Cruz; Ana";1,200.50\n2; Bob;\n2; Bob;', ';')
    expect(rows[1]).toEqual(['1', 'Dela Cruz; Ana', '1,200.50'])
    const p = profileColumns(rows[0], rows.slice(1))
    expect(p.map((c) => [c.name, c.type, c.empty, c.unique, c.spaces])).toEqual([
      ['id', 'number', 0, 2, 0],
      ['name', 'text', 0, 2, 2],
      ['amount', 'number', 2, 1, 0],
    ])
    expect(duplicateRowCount(rows.slice(1))).toBe(1)
  })
  it('makes a Markdown table', () => {
    expect(markdownTable(['a', 'b'], [[1, null], ['x|y', 'z']])).toBe('| a | b |\n| --- | --- |\n| 1 | NULL |\n| x\\|y | z |')
  })
})

describe('timestamps', () => {
  it('turns a wall clock in a zone into epoch time', () => {
    expect(wallClockToEpoch('2026-12-19', '08:00', 'Asia/Manila')).toEqual({ ok: true, value: Date.UTC(2026, 11, 19, 0, 0) })
    expect(wallClockToEpoch('2026-12-19', '08:00:30', 'UTC')).toEqual({ ok: true, value: Date.UTC(2026, 11, 19, 8, 0, 30) })
    expect(wallClockToEpoch('2026-07-01', '12:00', 'America/New_York')).toEqual({ ok: true, value: Date.UTC(2026, 6, 1, 16, 0) })
    expect(wallClockToEpoch('', '', 'UTC').ok).toBe(false)
  })
})

describe('cURL', () => {
  it('drops browser noise and writes a clean command with secrets hidden', () => {
    const req = {
      method: 'POST',
      url: 'https://api.test/v1/claims',
      query: [['token', 's3cret'] as [string, string]],
      headers: [['sec-ch-ua', '"Chrome"'], ['Authorization', 'Bearer abc'], ['Content-Type', 'application/json']] as [string, string][],
      body: `{"note":"it's"}`,
      notes: [],
    }
    const tidy = tidyRequest(req, true)
    expect(tidy.headers.map((h) => h[0])).toEqual(['Authorization', 'Content-Type'])
    const hide = (k: string, v: string) => (/auth|token/i.test(k) ? 'HIDDEN' : v)
    expect(cleanCurl(tidy, hide)).toBe(
      "curl -X POST 'https://api.test/v1/claims?token=HIDDEN' \\\n  -H 'Authorization: HIDDEN' \\\n  -H 'Content-Type: application/json' \\\n  --data-raw '{\"note\":\"it'\\''s\"}'",
    )
    const withSecret = { ...tidy, body: '{"user":"a","password":"hunter2"}' }
    expect(cleanCurl(withSecret, hide)).toContain(`--data-raw '{"user":"a","password":"•••• (hidden)"}'`)
    expect(cleanCurl(withSecret, hide, false)).toContain('hunter2')
    expect(cleanCurl({ ...tidy, body: 'user=a&password=hunter2' }, hide)).toContain("'user=a&password=•••• (hidden)'")
  })
})

describe('jsonErrorOffset', () => {
  it('finds the first error the way a strict parser does', () => {
    expect(jsonErrorOffset('{"a": 1}')).toBeNull()
    expect(jsonErrorOffset('[1, 2.5e3, "x\\u00e9", true, null, {"k": []}]')).toBeNull()
    expect(jsonErrorOffset('{"a": 1,\n "b": }')).toBe(15)
    expect(jsonErrorOffset('{"a": 1,}')).toBe(8)
    expect(jsonErrorOffset("{'a': 1}")).toBe(1)
    expect(jsonErrorOffset('[01]')).toBe(2)
    expect(jsonErrorOffset('{"a": tru}')).toBe(9)
    expect(jsonErrorOffset('{"a": 1} x')).toBe(9)
    expect(jsonErrorOffset('"abc')).toBe(4)
    expect(jsonErrorOffset('')).toBe(0)
  })
  it('gives line and column even when the message has no position', () => {
    const e = jsonError('{"a": 1,\n "b": }', new SyntaxError('Unexpected token'))
    expect([e.line, e.column]).toEqual([2, 7])
    expect(e.message).toContain('(line 2, column 7)')
    expect(e.context).toContain('2 |  "b": }')
  })
})
