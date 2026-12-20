import { describe, expect, it } from 'vitest'
import {
  addMonths,
  ageOn,
  boundaryValues,
  convertTimestamp,
  curlForTicket,
  edgeInputs,
  fullCombinationCount,
  pairwise,
  parseCurl,
  parseDay,
  parseParameters,
  periodBoundaries,
  shellWords,
  showDay,
  textStats,
  weekday,
} from '../src/lib/qaTools'

const ok = <T,>(r: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error)
  return r.value
}

describe('boundaryValues', () => {
  it('gives the classic seven values for an integer range', () => {
    const rows = ok(boundaryValues('1', '30'))
    expect(rows.map((r) => r.value)).toEqual(['0', '1', '2', '15', '29', '30', '31'])
    expect(rows.map((r) => r.expected)).toEqual(['Reject', 'Accept', 'Accept', 'Accept', 'Accept', 'Accept', 'Reject'])
  })
  it('handles decimal steps without floating-point noise', () => {
    const rows = ok(boundaryValues('0.10', '1.00', '0.01'))
    expect(rows.map((r) => r.value)).toEqual(['0.09', '0.10', '0.11', '0.55', '0.99', '1.00', '1.01'])
  })
  it('drops duplicates in a one-value range', () => {
    expect(ok(boundaryValues('5', '5')).map((r) => r.value)).toEqual(['4', '5', '6'])
  })
  it('explains bad input', () => {
    expect(boundaryValues('a', '1').ok).toBe(false)
    expect(boundaryValues('5', '1').ok).toBe(false)
    expect(boundaryValues('0', '1', '0').ok).toBe(false)
    expect(boundaryValues('0', '1', '0.3').ok).toBe(false)
  })
})

describe('dates', () => {
  it('parses only real dates', () => {
    expect(parseDay('2026-02-30')).toBeNull()
    expect(parseDay('2026-2-3')).toBeNull()
    expect(showDay(parseDay('2028-02-29')!)).toBe('2028-02-29')
    expect(weekday(parseDay('2026-12-19')!)).toBe('Saturday')
  })
  it('clamps month addition to the last day and says so', () => {
    const r = addMonths(parseDay('2026-01-31')!, 1)
    expect(showDay(r.day)).toBe('2026-02-28')
    expect(r.clamped).toBe(true)
    expect(showDay(addMonths(parseDay('2026-11-15')!, 3).day)).toBe('2027-02-15')
  })
  it('counts age on the birthday and handles 29 February', () => {
    const b = parseDay('2000-06-15')!
    expect(ageOn(b, parseDay('2018-06-14')!)).toBe(17)
    expect(ageOn(b, parseDay('2018-06-15')!)).toBe(18)
    const leap = parseDay('2004-02-29')!
    expect(ageOn(leap, parseDay('2022-02-28')!)).toBe(17)
    expect(ageOn(leap, parseDay('2022-03-01')!)).toBe(18)
    expect(ageOn(b, parseDay('1999-01-01')!)).toBeNull()
  })
  it('lists period boundaries inclusive of start and end', () => {
    const rows = ok(periodBoundaries('2026-01-01', '2026-12-31'))
    expect(rows.map((r) => `${r.date} ${r.expected}`)).toEqual([
      '2025-12-31 Outside',
      '2026-01-01 Inside',
      '2026-12-31 Inside',
      '2027-01-01 Outside',
    ])
    expect(ok(periodBoundaries('2026-05-05', '2026-05-05'))).toHaveLength(3)
    expect(periodBoundaries('2026-05-05', '2026-05-04').ok).toBe(false)
  })
})

describe('pairwise', () => {
  const covered = (params: { values: string[] }[], rows: number[][]) => {
    for (let i = 0; i < params.length; i++)
      for (let j = i + 1; j < params.length; j++)
        for (let a = 0; a < params[i].values.length; a++)
          for (let b = 0; b < params[j].values.length; b++)
            if (!rows.some((r) => r[i] === a && r[j] === b)) return false
    return true
  }
  it('parses lines and rejects bad ones', () => {
    const p = ok(parseParameters('Browser: Chrome, Firefox\n\nRole: Clerk, Admin, Clerk'))
    expect(p).toEqual([
      { name: 'Browser', values: ['Chrome', 'Firefox'] },
      { name: 'Role', values: ['Clerk', 'Admin'] },
    ])
    expect(parseParameters('Browser Chrome').ok).toBe(false)
    expect(parseParameters('Only: one').ok).toBe(false)
  })
  it('covers every pair with far fewer rows than all combinations', () => {
    const params = ok(
      parseParameters(
        'Plan: Gold, Silver, Bronze, None\nRole: Clerk, Nurse, Admin\nChannel: Web, Mobile, Counter\nDate: Past, Today, Future\nCode: Valid, Inactive, Unknown',
      ),
    )
    const rows = pairwise(params)
    expect(covered(params, rows)).toBe(true)
    expect(fullCombinationCount(params)).toBe(324)
    expect(rows.length).toBeLessThanOrEqual(20)
  })
  it('is deterministic', () => {
    const params = ok(parseParameters('A: 1, 2, 3\nB: x, y\nC: p, q, r'))
    expect(pairwise(params)).toEqual(pairwise(params))
  })
})

describe('text tools', () => {
  it('counts characters, UTF-16 units and bytes differently', () => {
    const s = textStats('Peña 😀')
    expect(s.characters).toBe(6)
    expect(s.utf16Units).toBe(7)
    expect(s.utf8Bytes).toBe(10)
    expect(s.nonAscii).toBe(2)
  })
  it('finds invisible characters and stray spaces', () => {
    const s = textStats(' ABC\u200b1\u00a0')
    expect(s.invisible).toEqual(['zero-width space', 'no-break space'])
    expect(s.leadingOrTrailingSpace).toBe(true)
  })
  it('builds length cases around the limit', () => {
    const inputs = edgeInputs(10)
    expect(inputs.slice(0, 3).map((i) => i.value.length)).toEqual([9, 10, 11])
    expect(inputs.some((i) => i.value === '')).toBe(true)
  })
})

describe('convertTimestamp', () => {
  it('reads seconds, milliseconds and ISO with zone', () => {
    expect(ok(convertTimestamp('1766102400')).utc).toBe('2025-12-19T00:00:00.000Z')
    expect(ok(convertTimestamp('1766102400000')).epochSeconds).toBe(1766102400)
    const v = ok(convertTimestamp('2026-12-19T08:00:00+08:00'))
    expect(v.utc).toBe('2026-12-19T00:00:00.000Z')
    expect(v.manila).toContain('08:00:00')
  })
  it('warns when no time zone is given', () => {
    expect(ok(convertTimestamp('2026-12-19 08:00')).read).toMatch(/No time zone/)
    expect(convertTimestamp('yesterday').ok).toBe(false)
  })
})

describe('cURL to ticket', () => {
  const chrome = `curl 'https://claims.example.test/api/v2/claims?member=M-1001&access_token=abc123' \\
  -H 'accept: application/json' \\
  -H 'authorization: Bearer eyJhbGciOi.secret.sig' \\
  -H 'cookie: SESSION=xyz; theme=dark' \\
  -H 'content-type: application/json' \\
  --data-raw $'{"memberId":"M-1001","password":"hunter2","lines":[{"code":"MED-7","qty":2}],"note":"it\\'s ok"}'`

  it('splits shell words with quotes and $-quotes', () => {
    expect(ok(shellWords(`curl -H "a: \\"b\\"" $'x\\ny' 'c d'`))).toEqual(['curl', '-H', 'a: "b"', 'x\ny', 'c d'])
    expect(shellWords("curl 'open").ok).toBe(false)
  })

  it('parses a DevTools "Copy as cURL" command', () => {
    const r = ok(parseCurl(chrome))
    expect(r.method).toBe('POST')
    expect(r.url).toBe('https://claims.example.test/api/v2/claims')
    expect(r.query).toEqual([
      ['member', 'M-1001'],
      ['access_token', 'abc123'],
    ])
    expect(r.headers.map(([k]) => k)).toEqual(['accept', 'authorization', 'cookie', 'content-type'])
  })

  it('hides tokens, cookies and secret JSON fields in the ticket text', () => {
    const text = curlForTicket(ok(parseCurl(chrome)))
    for (const secret of ['abc123', 'eyJhbGciOi', 'SESSION=xyz', 'hunter2']) expect(text).not.toContain(secret)
    expect(text).toContain('"memberId": "M-1001"')
    expect(text).toContain("it's ok")
    expect(text).toContain('accept: application/json')
    expect(curlForTicket(ok(parseCurl(chrome)), false)).toContain('hunter2')
  })

  it('handles -G, -u, --json, form bodies and passwords in the URL', () => {
    const g = ok(parseCurl("curl -G https://x.test/s -d q=price -d page=2"))
    expect(g.method).toBe('GET')
    expect(g.query).toEqual([
      ['q', 'price'],
      ['page', '2'],
    ])
    const u = ok(parseCurl('curl -u admin:pw https://user:pass@x.test/a'))
    expect(u.url).toBe('https://x.test/a')
    expect(curlForTicket(u)).not.toMatch(/user:pass|admin:pw/)
    expect(u.notes.join(' ')).toMatch(/removed/)
    const j = ok(parseCurl(`curl --json '{"a":1}' https://x.test`))
    expect(j.method).toBe('POST')
    const f = curlForTicket(ok(parseCurl("curl https://x.test -d 'user=ana&password=pw1'")))
    expect(f).toContain('user=ana')
    expect(f).not.toContain('pw1')
    expect(parseCurl('wget https://x.test').ok).toBe(false)
    expect(parseCurl('curl -X POST').ok).toBe(false)
  })
})
