/** Screenshot editor: shapes and pure helpers (geometry, pixelation). Drawing itself is in the component. */

export type RectTool = 'redact' | 'pixelate' | 'box' | 'highlight' | 'crop'
export type Tool = RectTool | 'arrow' | 'pen' | 'text' | 'step'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export type Shape =
  | ({ t: RectTool; color: string; width: number } & Rect)
  | { t: 'arrow'; x1: number; y1: number; x2: number; y2: number; color: string; width: number }
  | { t: 'pen'; pts: [number, number][]; color: string; width: number }
  | { t: 'text'; x: number; y: number; text: string; color: string; size: number; bg: boolean }
  | { t: 'step'; x: number; y: number; n: number; color: string; size: number }

export const RECT_TOOLS: readonly RectTool[] = ['redact', 'pixelate', 'box', 'highlight', 'crop']

export function rectFrom(a: { x: number; y: number }, b: { x: number; y: number }): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}

/** Keep a rectangle inside the image. Returns null if nothing is left. */
export function clampRect(r: Rect, width: number, height: number): Rect | null {
  const x = Math.max(0, Math.min(r.x, width))
  const y = Math.max(0, Math.min(r.y, height))
  const w = Math.min(r.x + r.w, width) - x
  const h = Math.min(r.y + r.h, height) - y
  return w > 0 && h > 0 ? { x, y, w, h } : null
}

/** The two back corners of an arrow head at (x2, y2). */
export function arrowHead(x1: number, y1: number, x2: number, y2: number, size: number): [[number, number], [number, number]] {
  const a = Math.atan2(y2 - y1, x2 - x1)
  const spread = Math.PI / 7
  return [
    [x2 - size * Math.cos(a - spread), y2 - size * Math.sin(a - spread)],
    [x2 - size * Math.cos(a + spread), y2 - size * Math.sin(a + spread)],
  ]
}

/** The number the next step marker gets: one more than the highest so far. */
export function nextStep(shapes: Shape[]): number {
  return shapes.reduce((n, s) => (s.t === 'step' ? Math.max(n, s.n) : n), 0) + 1
}

/** The crop that applies (the last one drawn), or the whole image. */
export function viewport(shapes: Shape[], width: number, height: number): Rect {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i]
    if (s.t === 'crop') return clampRect(s, width, height) ?? { x: 0, y: 0, w: width, h: height }
  }
  return { x: 0, y: 0, w: width, h: height }
}

/**
 * Replace each block of pixels with its average colour (RGBA, row-major), in place. The original
 * pixels are gone from the result, but large blocks are needed: small ones can still be read.
 */
export function pixelate(data: Uint8ClampedArray, width: number, height: number, block: number): void {
  const b = Math.max(2, Math.floor(block))
  for (let by = 0; by < height; by += b)
    for (let bx = 0; bx < width; bx += b) {
      const sum = [0, 0, 0, 0]
      let n = 0
      for (let y = by; y < Math.min(by + b, height); y++)
        for (let x = bx; x < Math.min(bx + b, width); x++) {
          const i = (y * width + x) * 4
          for (let k = 0; k < 4; k++) sum[k] += data[i + k]
          n++
        }
      for (let y = by; y < Math.min(by + b, height); y++)
        for (let x = bx; x < Math.min(bx + b, width); x++) {
          const i = (y * width + x) * 4
          for (let k = 0; k < 4; k++) data[i + k] = Math.round(sum[k] / n)
        }
    }
}

/** Block size for pixelation: at least 12 px, and coarse enough that text in the area cannot be read. */
export function pixelBlock(r: Rect): number {
  return Math.max(12, Math.round(Math.min(r.w, r.h) / 4))
}

/** Black or white, whichever reads better on a colour like #facc15. */
export function textOn(hex: string): string {
  const m = hex.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  if (!m) return '#ffffff'
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return lum > 0.179 ? '#000000' : '#ffffff'
}
