// Character counter: every common way of measuring text, so a tester can see which one a limit uses.
// Pure functions; runs only in the browser.

export type Unit = 'graphemes' | 'codePoints' | 'utf16' | 'utf8'

export const UNITS: { value: Unit; label: string; hint: string }[] = [
  { value: 'graphemes', label: 'Characters', hint: 'what a person counts: 👍🏽 and é are 1 each' },
  { value: 'codePoints', label: 'Code points', hint: 'what MySQL and PostgreSQL VARCHAR(n) count' },
  { value: 'utf16', label: 'UTF-16 units', hint: 'what HTML maxlength, JavaScript .length and SQL Server NVARCHAR(n) count' },
  { value: 'utf8', label: 'UTF-8 bytes', hint: 'what byte limits count, e.g. Oracle VARCHAR2(n BYTE), many APIs and files' },
]

/** Common field limits. How a system counts depends on its settings: confirm against the real one. */
export const PRESETS: { label: string; limit: number; unit: Unit }[] = [
  { label: 'HTML maxlength="100"', limit: 100, unit: 'utf16' },
  { label: 'VARCHAR(255) (MySQL, PostgreSQL)', limit: 255, unit: 'codePoints' },
  { label: 'NVARCHAR(255) (SQL Server)', limit: 255, unit: 'utf16' },
  { label: 'VARCHAR2(4000 BYTE) (Oracle)', limit: 4000, unit: 'utf8' },
  { label: 'One SMS (plain characters)', limit: 160, unit: 'graphemes' },
  { label: 'bcrypt password (first 72 bytes used)', limit: 72, unit: 'utf8' },
]

const graphemeSeg = () => new Intl.Segmenter(undefined, { granularity: 'grapheme' })

export function graphemes(text: string): string[] {
  return Array.from(graphemeSeg().segment(text), (s) => s.segment)
}

const enc = new TextEncoder()
export const utf8Length = (s: string) => enc.encode(s).length

export function measure(text: string, unit: Unit): number {
  if (unit === 'utf16') return text.length
  if (unit === 'utf8') return utf8Length(text)
  if (unit === 'codePoints') {
    let n = 0
    for (const _ of text) n++
    return n
  }
  return graphemes(text).length
}

const HIDDEN_NAMES: Record<number, string> = {
  0x09: 'tab',
  0x0d: 'carriage return',
  0xa0: 'no-break space',
  0xad: 'soft hyphen',
  0x200b: 'zero-width space',
  0x200c: 'zero-width non-joiner',
  0x200d: 'zero-width joiner',
  0x200e: 'left-to-right mark',
  0x200f: 'right-to-left mark',
  0x2028: 'line separator',
  0x2029: 'paragraph separator',
  0x202f: 'narrow no-break space',
  0x2060: 'word joiner',
  0x3000: 'ideographic space',
  0xfeff: 'byte order mark',
}

export const codeLabel = (cp: number) => 'U+' + cp.toString(16).toUpperCase().padStart(4, '0')

/** True for characters that are invisible or look like a normal space but are not. */
export function isHidden(ch: string): boolean {
  const cp = ch.codePointAt(0)!
  if (ch === '\n' || ch === ' ') return false
  if (HIDDEN_NAMES[cp]) return true
  return /[\p{Cc}\p{Cf}\p{Zs}\p{Zl}\p{Zp}]/u.test(ch)
}

export const hiddenName = (ch: string) => HIDDEN_NAMES[ch.codePointAt(0)!] ?? `control or format character ${codeLabel(ch.codePointAt(0)!)}`

export interface Counts {
  graphemes: number
  codePoints: number
  utf16: number
  utf8: number
  utf16Bytes: number
  /** Bytes in Latin-1 (ISO-8859-1), or null when a character does not fit in it. */
  latin1: number | null
  words: number
  sentences: number
  lines: number
  paragraphs: number
  longestLine: number
  whitespace: number
  letters: number
  uppercase: number
  lowercase: number
  digits: number
  punctuation: number
  nonAscii: number
  emoji: number
  combining: number
  lineEndings: { lf: number; crlf: number; cr: number }
  leadingSpace: boolean
  trailingSpace: boolean
  doubleSpaces: number
  hidden: { name: string; code: string; count: number }[]
  scripts: string[]
}

export function countText(text: string): Counts {
  const gs = graphemes(text)
  let codePoints = 0
  let whitespace = 0
  let letters = 0
  let uppercase = 0
  let lowercase = 0
  let digits = 0
  let punctuation = 0
  let nonAscii = 0
  let combining = 0
  let latin1 = true
  const hidden = new Map<string, { name: string; code: string; count: number }>()
  const scripts = new Set<string>()
  for (const ch of text) {
    codePoints++
    const cp = ch.codePointAt(0)!
    if (cp > 0x7f) nonAscii++
    if (cp > 0xff) latin1 = false
    if (/\s/u.test(ch)) whitespace++
    if (/\p{L}/u.test(ch)) {
      letters++
      if (/\p{Lu}/u.test(ch)) uppercase++
      else if (/\p{Ll}/u.test(ch)) lowercase++
      scripts.add(scriptOf(ch))
    } else if (/\p{Nd}/u.test(ch)) digits++
    else if (/\p{P}/u.test(ch)) punctuation++
    else if (/\p{M}/u.test(ch)) combining++
    if (isHidden(ch)) {
      const key = codeLabel(cp)
      const h = hidden.get(key) ?? { name: hiddenName(ch), code: key, count: 0 }
      h.count++
      hidden.set(key, h)
    }
  }
  const lines = text === '' ? [] : text.split(/\r\n|\r|\n/)
  const crlf = (text.match(/\r\n/g) ?? []).length
  const wordSeg = new Intl.Segmenter(undefined, { granularity: 'word' })
  let words = 0
  for (const s of wordSeg.segment(text)) if (s.isWordLike) words++
  const sentenceSeg = new Intl.Segmenter(undefined, { granularity: 'sentence' })
  let sentences = 0
  for (const s of sentenceSeg.segment(text)) if (/[\p{L}\p{N}]/u.test(s.segment)) sentences++
  return {
    graphemes: gs.length,
    codePoints,
    utf16: text.length,
    utf8: utf8Length(text),
    utf16Bytes: text.length * 2,
    latin1: latin1 ? codePoints : null,
    words,
    sentences,
    lines: lines.length,
    paragraphs: text.split(/(?:\r?\n|\r)[ \t]*(?:\r?\n|\r)/).filter((p) => p.trim()).length,
    longestLine: lines.reduce((m, l) => Math.max(m, graphemes(l).length), 0),
    whitespace,
    letters,
    uppercase,
    lowercase,
    digits,
    punctuation,
    nonAscii,
    emoji: gs.filter((g) => /\p{Extended_Pictographic}/u.test(g)).length,
    combining,
    lineEndings: { lf: (text.match(/(?<!\r)\n/g) ?? []).length, crlf, cr: (text.match(/\r(?!\n)/g) ?? []).length },
    leadingSpace: /^\s/u.test(text),
    trailingSpace: /\s$/u.test(text),
    doubleSpaces: (text.match(/ {2,}/g) ?? []).length,
    hidden: [...hidden.values()],
    scripts: [...scripts].sort(),
  }
}

function scriptOf(ch: string): string {
  if (/\p{Script=Latin}/u.test(ch)) return 'Latin'
  if (/\p{Script=Cyrillic}/u.test(ch)) return 'Cyrillic'
  if (/\p{Script=Greek}/u.test(ch)) return 'Greek'
  if (/\p{Script=Han}/u.test(ch)) return 'Chinese/Japanese (Han)'
  if (/\p{Script=Arabic}/u.test(ch)) return 'Arabic'
  return 'Other'
}

export interface Cut {
  kept: string
  over: string
  used: number
  /** What a plain cut at the limit (as many systems do) would break, if anything. */
  splits: string | null
}

/** Cuts text to a limit without breaking a character, and says what a plain cut would break. */
export function cutAt(text: string, unit: Unit, limit: number): Cut {
  let used = 0
  let i = 0
  const gs = graphemes(text)
  let k = 0
  for (; k < gs.length; k++) {
    const m = measure(gs[k], unit)
    if (used + m > limit) break
    used += m
    i += gs[k].length
  }
  const kept = text.slice(0, i)
  const over = text.slice(i)
  let splits: string | null = null
  if (over && used < limit) {
    const g = gs[k]
    splits = `A plain cut at ${limit} ${unitWord(unit, limit)} would split “${g}” (${measure(g, unit)} ${unitWord(unit, measure(g, unit))}) in the middle and store a broken character. Check what the system actually saves.`
  }
  return { kept, over, used, splits }
}

export function unitWord(unit: Unit, n: number): string {
  const one = n === 1
  return {
    graphemes: one ? 'character' : 'characters',
    codePoints: one ? 'code point' : 'code points',
    utf16: one ? 'UTF-16 unit' : 'UTF-16 units',
    utf8: one ? 'byte' : 'bytes',
  }[unit]
}

// ---- SMS -----------------------------------------------------------------------------------------------

const GSM_BASIC = new Set(
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà',
)
const GSM_EXTENDED = new Set('^{}\\[~]|€\f')

export interface Sms {
  encoding: 'GSM-7' | 'UCS-2'
  units: number
  segments: number
  perSegment: number
  /** Characters that force UCS-2 (each listed once). */
  forcing: string[]
  /** GSM-7 characters that take two units. */
  doubles: string[]
}

/** Standard SMS segment arithmetic (GSM 03.38 alphabet, no national language tables). */
export function smsInfo(text: string): Sms {
  const forcing = new Set<string>()
  const doubles = new Set<string>()
  let units = 0
  for (const ch of text) {
    if (GSM_BASIC.has(ch)) units++
    else if (GSM_EXTENDED.has(ch)) {
      units += 2
      doubles.add(ch)
    } else forcing.add(ch)
  }
  if (forcing.size) {
    const u = text.length
    return { encoding: 'UCS-2', units: u, segments: u === 0 ? 0 : u <= 70 ? 1 : Math.ceil(u / 67), perSegment: u <= 70 ? 70 : 67, forcing: [...forcing], doubles: [] }
  }
  return {
    encoding: 'GSM-7',
    units,
    segments: units === 0 ? 0 : units <= 160 ? 1 : Math.ceil(units / 153),
    perSegment: units <= 160 ? 160 : 153,
    forcing: [],
    doubles: [...doubles],
  }
}

// ---- Character inspector -----------------------------------------------------------------------------

export interface CharRow {
  char: string
  code: string
  kind: string
  count: number
  unusual: boolean
}

function kindOf(ch: string): string {
  if (isHidden(ch)) return 'hidden: ' + hiddenName(ch)
  if (ch === ' ') return 'space'
  if (ch === '\n') return 'line break'
  const cp = ch.codePointAt(0)!
  if (cp >= 0x1f3fb && cp <= 0x1f3ff) return 'emoji skin-tone modifier'
  if (/\p{Extended_Pictographic}/u.test(ch)) return 'emoji'
  if (/\p{L}/u.test(ch)) return `letter (${scriptOf(ch)})`
  if (/\p{Nd}/u.test(ch)) return 'digit'
  if (/\p{M}/u.test(ch)) return 'combining mark'
  if (/\p{P}/u.test(ch)) return 'punctuation'
  if (/\p{S}/u.test(ch)) return 'symbol'
  return 'other'
}

/** Distinct code points with counts, most frequent first. `unusual` = non-ASCII or hidden. */
export function charTable(text: string): CharRow[] {
  const m = new Map<string, number>()
  for (const ch of text) m.set(ch, (m.get(ch) ?? 0) + 1)
  return [...m.entries()]
    .map(([char, count]) => {
      const cp = char.codePointAt(0)!
      return { char, code: codeLabel(cp), kind: kindOf(char), count, unusual: cp > 0x7e || (cp < 0x20 && char !== '\n') }
    })
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
}

/** Shows invisible characters as visible markers. */
export function markHidden(text: string): string {
  let out = ''
  for (const ch of text) {
    if (ch === '\t') out += '→'
    else if (ch === '\r') out += '␍'
    else if (isHidden(ch)) out += `⟦${codeLabel(ch.codePointAt(0)!)}⟧`
    else out += ch
  }
  return out
}

/** Removes zero-width and format characters, turns unusual spaces into normal spaces. Keeps tabs and line breaks. */
export function cleanText(text: string): string {
  let out = ''
  for (const ch of text) {
    if (ch === '\t' || ch === '\r' || ch === '\n') out += ch
    else if (/[\p{Zs}\p{Zl}\p{Zp}]/u.test(ch)) out += ch === '\u2028' || ch === '\u2029' ? '\n' : ' '
    else if (/[\p{Cc}\p{Cf}]/u.test(ch) || ch === '\u00ad') out += ''
    else out += ch
  }
  return out
}
