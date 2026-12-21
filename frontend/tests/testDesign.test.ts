import { describe, expect, it } from 'vitest'
import { parseDay, parseParameters, showDay } from '../src/lib/qaTools'
import {
  addUnit,
  addWorkdays,
  boundaryCases,
  cleanHidden,
  counterString,
  coveringRows,
  dayInfo,
  diffYmd,
  edgeCasesFor,
  missingCombinations,
  parseConstraints,
  parseHolidays,
  patientRows,
  periodCases,
  toJsonRows,
  toSqlInsert,
  tupleCount,
  workdaysBetween,
} from '../src/lib/testDesign'

const ok = <T,>(r: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error)
  return r.value
}
const d = (s: string) => parseDay(s)!

describe('counterString', () => {
  it('puts each * at the position its number names', () => {
    expect(counterString(10)).toBe('*3*5*7*10*')
    expect(counterString(1)).toBe('*')
    expect(counterString(0)).toBe('')
    for (const n of [2, 9, 11, 99, 100, 101, 1234]) {
      const s = counterString(n)
      expect(s).toHaveLength(n)
      for (const m of s.matchAll(/(\d+)\*/g)) expect(m.index! + m[0].length).toBe(Number(m[1]))
    }
  })
})

describe('boundaryCases', () => {
  it('gives 3-value boundaries for an inclusive integer range, like the original tool', () => {
    const r = ok(boundaryCases({ kind: 'number', min: '1', max: '30' }))
    expect(r.cases.map((c) => `${c.value} ${c.expected}`)).toEqual(['0 Reject', '1 Accept', '2 Accept', '15 Accept', '29 Accept', '30 Accept', '31 Reject'])
    expect(r.partitions.map((p) => p.expected)).toEqual(['Reject', 'Accept', 'Reject'])
    expect(r.allowed).toBe('1 to 30')
  })
  it('2-value analysis drops the inside neighbours', () => {
    const r = ok(boundaryCases({ kind: 'number', min: '1', max: '30', points: 2 }))
    expect(r.cases.map((c) => c.value)).toEqual(['0', '1', '15', '30', '31'])
  })
  it('exclusive edges move the allowed range in by one step', () => {
    // "more than 0.00 and less than 100.00"
    const r = ok(boundaryCases({ kind: 'number', min: '0.00', max: '100.00', step: '0.01', minEdge: 'exclusive', maxEdge: 'exclusive' }))
    expect(r.allowed).toBe('0.01 to 99.99')
    expect(r.cases[0]).toMatchObject({ value: '0.00', expected: 'Reject' })
    expect(r.cases.at(-1)).toMatchObject({ value: '100.00', expected: 'Reject' })
    expect(r.extras.find((x) => /decimal place/.test(x.why))?.value).toBe('50.005')
  })
  it('text length cases are counter strings of the right lengths', () => {
    const r = ok(boundaryCases({ kind: 'length', min: '0', max: '10' }))
    expect(r.cases.map((c) => c.value.length)).toEqual([0, 1, 5, 9, 10, 11])
    expect(r.cases.at(-1)!.value).toBe('2*4*6*8*11*')
    expect(r.cases.at(-1)!.value).toHaveLength(11)
    expect(r.partitions).toHaveLength(2) // nothing below length 0
  })
  it('date ranges use real calendar days', () => {
    const r = ok(boundaryCases({ kind: 'date', min: '2026-01-01', max: '2026-12-31' }))
    expect(r.cases.map((c) => c.value)).toEqual(['2025-12-31', '2026-01-01', '2026-01-02', '2026-07-02', '2026-12-30', '2026-12-31', '2027-01-01'])
    expect(r.extras[0].value).toBe('2026-02-29')
  })
  it('explains bad input', () => {
    expect(boundaryCases({ kind: 'number', min: '5', max: '1' })).toMatchObject({ ok: false, error: 'Minimum must not be greater than maximum.' })
    expect(boundaryCases({ kind: 'number', min: '1', max: '1', minEdge: 'exclusive' }).ok).toBe(false)
    expect(boundaryCases({ kind: 'length', min: '1.5', max: '3' }).ok).toBe(false)
    expect(boundaryCases({ kind: 'date', min: '2026-02-30', max: '2026-03-01' }).ok).toBe(false)
  })
})

describe('dates', () => {
  it('describes a day', () => {
    expect(dayInfo(d('2026-12-31'))).toEqual({ weekday: 'Thursday', isoWeek: 53, dayOfYear: 365, quarter: 4, leapYear: false, daysInMonth: 31 })
    expect(dayInfo(d('2027-01-01')).isoWeek).toBe(53) // belongs to 2026's last ISO week
    expect(dayInfo(d('2028-02-10'))).toMatchObject({ leapYear: true, daysInMonth: 29, isoWeek: 6 })
  })
  it('counts years, months and days', () => {
    expect(diffYmd(d('2026-01-31'), d('2026-03-01'))).toEqual({ years: 0, months: 1, days: 0 })
    expect(diffYmd(d('2026-01-31'), d('2026-02-28'))).toEqual({ years: 0, months: 0, days: 28 })
    // Agrees with ageOn: a 29 February birthday is reached on 1 March in other years.
    expect(diffYmd(d('2008-02-29'), d('2026-02-28'))).toEqual({ years: 17, months: 11, days: 30 })
    expect(diffYmd(d('2008-02-29'), d('2026-03-01'))).toEqual({ years: 18, months: 0, days: 0 })
    expect(diffYmd(d('2000-02-29'), d('2026-12-21'))).toEqual({ years: 26, months: 9, days: 22 })
    expect(diffYmd(d('2026-02-01'), d('2026-01-01'))).toBeNull()
  })
  it('adds weeks and years (29 February moves to 28 February)', () => {
    expect(showDay(addUnit(d('2026-12-21'), 2, 'weeks').day)).toBe('2027-01-04')
    const y = addUnit(d('2028-02-29'), 1, 'years')
    expect([showDay(y.day), y.clamped]).toEqual(['2029-02-28', true])
  })
  it('counts and adds working days, skipping weekends and listed holidays', () => {
    const h = ok(parseHolidays('2026-12-25, 2026-12-30\n2026-12-31'))
    // Mon 21 Dec → Fri 1 Jan: 22,23,24 are working days; 25 holiday; 28,29 working; 30,31 holidays; 1 Jan working.
    expect(workdaysBetween(d('2026-12-21'), d('2027-01-01'), h)).toBe(6)
    expect(workdaysBetween(d('2027-01-01'), d('2026-12-21'), h)).toBe(-6)
    expect(showDay(addWorkdays(d('2026-12-24'), 1, h))).toBe('2026-12-28')
    expect(showDay(addWorkdays(d('2026-12-28'), -1, h))).toBe('2026-12-24')
    expect(showDay(addWorkdays(d('2026-12-26'), 0, h))).toBe('2026-12-28') // Saturday rolls to Monday
    expect(parseHolidays('2026-13-01').ok).toBe(false)
  })
  it('lists period test dates, with the risky dates inside', () => {
    const rows = ok(periodCases('2027-12-15', '2028-03-10'))
    expect(rows.map((r) => `${r.date} ${r.expected}`)).toEqual([
      '2027-12-14 Outside',
      '2027-12-15 Inside',
      '2027-12-31 Inside',
      '2028-02-29 Inside',
      '2028-03-10 Inside',
      '2028-03-11 Outside',
    ])
    const ex = ok(periodCases('2026-01-01', '2026-01-31', 'exclusive', 'exclusive'))
    expect(ex[0]).toMatchObject({ date: '2026-01-01', expected: 'Outside', why: 'The start date itself (excluded)' })
    expect(ex.at(-1)).toMatchObject({ date: '2026-01-31', expected: 'Outside' })
  })
})

describe('coveringRows', () => {
  const params = ok(parseParameters('Plan: Gold, Silver, Bronze\nRole: Clerk, Nurse, Admin\nChannel: Web, Mobile\nService date: Past, Today, Future'))
  it('covers every pair, in no more rows than the old greedy method', () => {
    const r = ok(coveringRows(params, 2))
    expect(missingCombinations(params, r.rows, 2)).toBe(0)
    expect(r.rows.length).toBeLessThanOrEqual(10)
    expect(r.rows.length).toBeGreaterThanOrEqual(9) // 3 × 3 pairs need at least 9 rows
    expect(r.total).toBe(tupleCount(params, 2))
    expect(ok(coveringRows(params, 2)).rows).toEqual(r.rows) // deterministic
  })
  it('covers every triple with 3-wise', () => {
    const r = ok(coveringRows(params, 3))
    expect(missingCombinations(params, r.rows, 3)).toBe(0)
    expect(r.rows.length).toBeLessThan(54)
    expect(r.rows.length).toBeGreaterThanOrEqual(27)
  })
  it('never produces a forbidden combination and still covers the rest', () => {
    const forbids = ok(parseConstraints('Plan = Bronze & Channel = Mobile\nrole=admin and service date=past', params))
    expect(forbids).toHaveLength(2)
    const r = ok(coveringRows(params, 2, forbids))
    for (const row of r.rows) {
      expect(row[0] === 2 && row[2] === 1).toBe(false)
      expect(row[1] === 2 && row[3] === 0).toBe(false)
    }
    expect(r.excluded).toBe(2)
    expect(missingCombinations(params, r.rows, 2, forbids)).toBe(0)
    expect(r.impossible).toEqual([])
  })
  it('reports combinations no valid row can contain', () => {
    const p = ok(parseParameters('A: 1, 2\nB: x, y\nC: p'))
    // A=1 needs C=p, but A=1 & C=p is not forbidden; forbid B=x & C=p: then B=x can never appear.
    const r = ok(coveringRows(p, 2, ok(parseConstraints('B = x & C = p', p))))
    expect(r.impossible).toEqual(['A = 1 & B = x', 'A = 2 & B = x'])
    for (const row of r.rows) expect(row[1]).toBe(1)
  })
  it('explains bad constraints', () => {
    expect(parseConstraints('Plan = Platinum & Role = Clerk', params)).toMatchObject({ ok: false })
    expect(parseConstraints('Colour = Red & Role = Clerk', params)).toMatchObject({ ok: false })
    expect(parseConstraints('Plan = Gold', params)).toMatchObject({ ok: false })
    expect(parseConstraints('# a comment\n\n', params)).toEqual({ ok: true, value: [] })
  })
})

describe('edge cases and patients', () => {
  it('gives field-specific cases with length cases around the limit', () => {
    const text = edgeCasesFor('text', 10)
    expect(text.slice(0, 3).map((c) => [c.value.length, c.expected])).toEqual([[9, 'Accept'], [10, 'Accept'], [11, 'Reject']])
    const email = edgeCasesFor('email', 50)
    // Only the reserved .test domain (and localhost), so no test mail can reach a real mailbox.
    const domains = email.map((c) => c.value.trim().match(/@([^@\s]+)$/)?.[1]?.toLowerCase()).filter(Boolean)
    expect(new Set(domains)).toEqual(new Set(['example.test', 'mail.example.test', 'localhost']))
    expect(email.find((c) => c.label.startsWith('Local part of 65'))!.value.split('@')[0]).toHaveLength(65)
    expect(edgeCasesFor('password', 1).find((c) => c.label.startsWith('72'))!.value).toHaveLength(72)
    expect(edgeCasesFor('url', 1).find((c) => c.label.startsWith('2,000'))!.value).toHaveLength(2000)
  })
  it('removes hidden characters', () => {
    expect(cleanHidden('A\u200bB\u00a0C\ufeff')).toBe('AB C')
  })
  it('adds age, email and status columns and exports SQL and JSON', () => {
    const base = [
      { patient_id: 'TEST-00001', name: "Test Patient O'Brien 1", birth_date: '2000-02-29', sex: 'F', plan: 'GOLD', plan_end: '2026-01-28' },
      { patient_id: 'TEST-00002', name: 'Test Patient Bravo 2', birth_date: '1990-05-01', sex: 'M', plan: '', plan_end: '' },
    ]
    const cols = ['patient_id', 'name', 'age', 'plan_end', 'email', 'status'] as const
    const rows = patientRows(base, [...cols], d('2026-12-21'))
    expect(rows[0]).toEqual(['TEST-00001', "Test Patient O'Brien 1", '26', '2026-01-28', 'test.patient1@example.test', 'Expired'])
    expect(rows[1][5]).toBe('No plan')
    expect(toSqlInsert('patients', [...cols], rows).split('\n')[0]).toBe(
      "INSERT INTO patients (patient_id, name, age, plan_end, email, status) VALUES ('TEST-00001', 'Test Patient O''Brien 1', 26, '2026-01-28', 'test.patient1@example.test', 'Expired');",
    )
    expect(toSqlInsert('patients', [...cols], rows).split('\n')[1]).toContain(', NULL, ')
    expect(JSON.parse(toJsonRows([...cols], rows))[1]).toMatchObject({ age: 36, plan_end: null })
  })
})
