import { describe, expect, it } from 'vitest'
import { addNote, clock, elapsed, end, newSession, pause, quickTag, report, start } from '../src/lib/session'

describe('test session', () => {
  it('counts running time only, across pauses', () => {
    let s = { ...newSession(), charter: 'Explore claims', minutes: 30 }
    s = start(s, 1_000)
    s = pause(s, 61_000)
    expect(elapsed(s, 999_999)).toBe(60_000)
    s = start(s, 100_000)
    expect(elapsed(s, 130_000)).toBe(90_000)
    s = end(s, 160_000)
    expect([elapsed(s, 999_999), s.startedAt, s.endedAt]).toEqual([120_000, 1_000, 160_000])
    expect(start(s, 200_000)).toBe(s) // an ended session does not restart
  })

  it('tags notes from a prefix and writes the report grouped by tag', () => {
    expect(quickTag('b: price not refreshed', 'note')).toEqual({ tag: 'bug', text: 'price not refreshed' })
    expect(quickTag('? who owns this', 'note')).toEqual({ tag: 'question', text: 'who owns this' })
    expect(quickTag('back button works', 'idea')).toEqual({ tag: 'idea', text: 'back button works' })
    let s = start({ ...newSession(), charter: 'Explore claims', area: 'Claims', build: 'UAT 2.4', minutes: 1 }, 0)
    s = addNote(s, 'b: price not refreshed', 'note', 5_000, '1')
    s = addNote(s, 'q: rounding rule?', 'note', 65_000, '2')
    s = addNote(s, '   ', 'note', 66_000, '3')
    expect(s.notes.length).toBe(2)
    const md = report(s, 90_000, 'markdown')
    expect(md).toContain('# Test session: Explore claims')
    expect(md).toContain('**Time spent**: 1:30 of 1 min planned (1 min over)')
    expect(md).toContain('**Notes**: 1 bug, 1 question')
    expect(md).toMatch(/## Bug\n- \[0:05\] price not refreshed/)
    expect(report(s, 90_000, 'wiki')).toMatch(/h3\. Question\n\* \[1:05\] rounding rule\?/)
    expect(clock(3_725_000)).toBe('1:02:05')
  })
})
