import { describe, expect, it, vi } from 'vitest'
import {
  base64Decode,
  base64Encode,
  compareJson,
  decodeJwt,
  diffLines,
  formatJson,
  csvHasUnclosedQuote,
  formatXml,
  parseCsv,
  sha256Hex,
  syntheticPatients,
  testRegex,
  toCsv,
  urlDecode,
} from '../src/lib/tools'

describe('JSON', () => {
  it('formats and minifies', () => {
    expect(formatJson('{"a":1,"b":[1,2]}')).toEqual({ ok: true, value: '{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n}' })
    expect(formatJson('{ "a" : 1 }', 'minify')).toEqual({ ok: true, value: '{"a":1}' })
  })
  it('reports errors (with a position when the engine gives one)', () => {
    const r = formatJson('{"a":1,}')
    expect(r.ok).toBe(false)
    expect(formatJson('   ').ok).toBe(false)
  })
  it('compares ignoring key order', () => {
    expect(compareJson({ a: 1, b: 2 }, { b: 2, a: 1 })).toEqual([])
    const d = compareJson({ a: 1, b: [1, 2], c: 'x', 'odd key': 1 }, { a: '1', b: [1], d: true, 'odd key': 2 })
    expect(d).toEqual([
      { path: '$.a', kind: 'type', left: 1, right: '1' },
      { path: '$.b[1]', kind: 'removed', left: 2 },
      { path: '$.c', kind: 'removed', left: 'x' },
      { path: '$.d', kind: 'added', right: true },
      { path: '$["odd key"]', kind: 'changed', left: 1, right: 2 },
    ])
  })
})

describe('XML', () => {
  it('pretty prints', () => {
    const r = formatXml('<a x="1"><b>hi</b><c/></a>')
    expect(r).toEqual({ ok: true, value: '<a x="1">\n  <b>hi</b>\n  <c/>\n</a>' })
  })
  it('reports invalid XML', () => {
    const bad = formatXml('<a><b></a>')
    expect(bad.ok).toBe(false)
    if (!bad.ok) {
      expect(bad.error).toMatch(/^Not valid XML: \S/)
      expect(bad.error).not.toMatch(/This page contains|Below is a rendering/)
    }
  })
})

describe('encoding', () => {
  it('round-trips UTF-8 base64 and accepts base64url', () => {
    const enc = base64Encode('Ñiño ✓')
    expect(base64Decode(enc)).toEqual({ ok: true, value: 'Ñiño ✓' })
    expect(base64Decode('eyJhIjoxfQ')).toEqual({ ok: true, value: '{"a":1}' })
    expect(base64Decode('%%%').ok).toBe(false)
  })
  it('URL-decodes and rejects broken escapes', () => {
    expect(urlDecode('a%20b+c')).toEqual({ ok: true, value: 'a b c' })
    expect(urlDecode('%E0%A4%A').ok).toBe(false)
  })
})

describe('JWT', () => {
  const token = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0IiwiZXhwIjoxNzAwMDAwMDAwfQ.sig'
  it('decodes header, payload and times without verifying', () => {
    const r = decodeJwt(token, Date.UTC(2026, 0, 1))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.header).toEqual({ alg: 'HS256' })
    expect(r.value.payload).toEqual({ sub: 'test', exp: 1700000000 })
    expect(r.value.times).toEqual([{ claim: 'exp', value: '2023-11-14T22:13:20Z', past: true }])
  })
  it('rejects malformed tokens', () => {
    expect(decodeJwt('abc').ok).toBe(false)
    expect(decodeJwt('a.b.c').ok).toBe(false)
  })
})

describe('regex', () => {
  it('lists matches and groups', () => {
    const r = testRegex('(\\d{4})-(\\d{2})', '', 'from 2026-01 to 2026-12')
    expect(r).toEqual({
      ok: true,
      value: [
        { index: 5, text: '2026-01', groups: ['2026', '01'] },
        { index: 16, text: '2026-12', groups: ['2026', '12'] },
      ],
    })
  })
  it('reports invalid patterns and handles empty matches', () => {
    expect(testRegex('(', '', 'x').ok).toBe(false)
    const r = testRegex('x*', '', 'ab')
    expect(r.ok && r.value.length).toBe(3)
  })
})

describe('diff', () => {
  it('marks added and removed lines', () => {
    expect(diffLines('a\nb\nc', 'a\nc\nd')).toEqual({
      ok: true,
      value: [
        { kind: 'same', text: 'a' },
        { kind: 'removed', text: 'b' },
        { kind: 'same', text: 'c' },
        { kind: 'added', text: 'd' },
      ],
    })
  })
})

describe('CSV', () => {
  it('quotes and guards against formula injection', () => {
    expect(toCsv([['a,b', 'say "hi"', '=SUM(A1)', -5, null]])).toBe('"a,b","say ""hi""",\'=SUM(A1),-5,')
  })
  it('parses quoted fields and newlines', () => {
    expect(csvHasUnclosedQuote('a,"b')).toBe(true)
    expect(csvHasUnclosedQuote('a,"b ""quoted"" c",d')).toBe(false)
    expect(csvHasUnclosedQuote('a,b')).toBe(false)
    expect(parseCsv('a,"b,c"\r\n"x\ny","q""q"')).toEqual([
      ['a', 'b,c'],
      ['x\ny', 'q"q'],
    ])
  })
})

describe('synthetic patients', () => {
  it('is deterministic, obviously fake and includes edge cases', () => {
    const a = syntheticPatients(10, 7)
    expect(syntheticPatients(10, 7)).toEqual(a)
    expect(syntheticPatients(10, 8)).not.toEqual(a)
    expect(a.every((p) => p.patient_id.startsWith('TEST-') && p.name.startsWith('Test Patient'))).toBe(true)
    expect(a[0].birth_date).toBe('2000-02-29')
    expect(a[2].plan).toBe('')
    expect(syntheticPatients(5000).length).toBe(1000)
  })

  it('keeps each row consistent: no plan means no plan end, and no plan ends before birth', () => {
    for (const seed of [1, 2, 3, 7, 42]) {
      for (const p of syntheticPatients(300, seed)) {
        if (!p.plan) expect(p.plan_end).toBe('')
        if (p.plan_end) expect(p.plan_end > p.birth_date).toBe(true)
      }
    }
  })

  it("uses this computer's date for the newborn, not the UTC date", () => {
    vi.useFakeTimers()
    // 06:00 on 21 Dec in Manila is still 20 Dec in UTC; the test runner's own zone decides "today".
    vi.setSystemTime(new Date(2026, 11, 21, 6, 0, 0))
    try {
      const newborn = syntheticPatients(5, 1)[3]
      expect(newborn.birth_date).toBe('2026-12-21')
      expect(newborn.plan_end > newborn.birth_date).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('hash', () => {
  it('computes SHA-256', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})
