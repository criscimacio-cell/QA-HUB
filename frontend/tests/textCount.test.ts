import { describe, expect, it } from 'vitest'
import { charTable, cleanText, countText, cutAt, markHidden, measure, smsInfo } from '../src/lib/textCount'

describe('character counter', () => {
  it('counts the same text in every unit', () => {
    const t = 'ñ😀👍🏽e\u0301'
    expect(measure(t, 'graphemes')).toBe(4)
    expect(measure(t, 'codePoints')).toBe(6)
    expect(measure(t, 'utf16')).toBe(9)
    expect(measure(t, 'utf8')).toBe(2 + 4 + 8 + 3)
    expect(measure('', 'graphemes')).toBe(0)
  })

  it('counts words, sentences, lines, paragraphs and line endings', () => {
    const c = countText('Hello world. Second one!\r\n\r\nNew para\nlast')
    expect(c.words).toBe(7)
    expect(c.sentences).toBe(4) // a line break ends a sentence too
    expect(c.lines).toBe(4)
    expect(c.paragraphs).toBe(2)
    expect(c.lineEndings).toEqual({ lf: 1, crlf: 2, cr: 0 })
    expect(c.longestLine).toBe(24)
    expect(countText('').lines).toBe(0)
  })

  it('finds hidden characters, mixed scripts and Latin-1 fit', () => {
    const c = countText(' pаypal\u200b\u00a0x ')
    expect(c.hidden.map((h) => h.code)).toEqual(['U+200B', 'U+00A0'])
    expect(c.scripts).toEqual(['Cyrillic', 'Latin'])
    expect(c.leadingSpace && c.trailingSpace).toBe(true)
    expect(c.latin1).toBeNull()
    expect(countText('café').latin1).toBe(4)
    expect(markHidden('a\u200bb\tc')).toBe('a⟦U+200B⟧b→c')
    expect(cleanText('a\u200bb\u00a0c\u2028d\te')).toBe('ab c\nd\te')
  })

  it('cuts at a limit without breaking a character, and says what a plain cut would break', () => {
    const bytes = cutAt('abcñ', 'utf8', 4)
    expect(bytes.kept).toBe('abc')
    expect(bytes.over).toBe('ñ')
    expect(bytes.splits).toContain('“ñ” (2 bytes)')
    const units = cutAt('ab😀', 'utf16', 3)
    expect(units.kept).toBe('ab')
    expect(units.splits).toContain('UTF-16')
    const clean = cutAt('abcdef', 'graphemes', 4)
    expect([clean.kept, clean.over, clean.splits]).toEqual(['abcd', 'ef', null])
    expect(cutAt('👍🏽x', 'codePoints', 1).kept).toBe('')
  })

  it('works out SMS encoding and segments', () => {
    expect(smsInfo('a'.repeat(160))).toMatchObject({ encoding: 'GSM-7', segments: 1 })
    expect(smsInfo('a'.repeat(161))).toMatchObject({ encoding: 'GSM-7', segments: 2, perSegment: 153 })
    expect(smsInfo('Señor €5')).toMatchObject({ encoding: 'GSM-7', units: 9, doubles: ['€'] })
    expect(smsInfo('Hi 😀')).toMatchObject({ encoding: 'UCS-2', units: 5, segments: 1, forcing: ['😀'] })
    expect(smsInfo('ş'.repeat(71)).segments).toBe(2)
    expect(smsInfo('').segments).toBe(0)
  })

  it('lists distinct characters, most frequent first, with unusual ones marked', () => {
    const rows = charTable('aab\u200b')
    expect(rows[0]).toMatchObject({ char: 'a', count: 2, unusual: false })
    expect(rows.find((r) => r.code === 'U+200B')).toMatchObject({ unusual: true, kind: 'hidden: zero-width space' })
  })
})
