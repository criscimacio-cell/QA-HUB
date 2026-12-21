import { describe, expect, it } from 'vitest'
import { arrowHead, clampRect, nextStep, pixelate, pixelBlock, rectFrom, textOn, viewport, type Shape } from '../src/lib/annotate'

describe('screenshot editor helpers', () => {
  it('builds rectangles from any drag direction and keeps them inside the image', () => {
    expect(rectFrom({ x: 50, y: 40 }, { x: 10, y: 60 })).toEqual({ x: 10, y: 40, w: 40, h: 20 })
    expect(clampRect({ x: -10, y: 5, w: 50, h: 500 }, 100, 100)).toEqual({ x: 0, y: 5, w: 40, h: 95 })
    expect(clampRect({ x: 120, y: 0, w: 10, h: 10 }, 100, 100)).toBeNull()
  })
  it('points the arrow head back along the line', () => {
    const [a, b] = arrowHead(0, 0, 100, 0, 20)
    expect(a[0]).toBeLessThan(100)
    expect(b[0]).toBeLessThan(100)
    expect(Math.sign(a[1])).toBe(-Math.sign(b[1]))
    expect(Math.hypot(100 - a[0], a[1])).toBeCloseTo(20)
  })
  it('numbers steps after the highest so far, and uses the last crop', () => {
    const shapes: Shape[] = [
      { t: 'step', x: 1, y: 1, n: 1, color: '#f00', size: 24 },
      { t: 'crop', x: 10, y: 10, w: 50, h: 50, color: '', width: 0 },
      { t: 'step', x: 1, y: 1, n: 4, color: '#f00', size: 24 },
      { t: 'crop', x: 0, y: 0, w: 500, h: 30, color: '', width: 0 },
    ]
    expect(nextStep(shapes)).toBe(5)
    expect(nextStep([])).toBe(1)
    expect(viewport(shapes, 200, 100)).toEqual({ x: 0, y: 0, w: 200, h: 30 })
    expect(viewport([], 200, 100)).toEqual({ x: 0, y: 0, w: 200, h: 100 })
  })
  it('pixelates to block averages so the original pixels are gone', () => {
    // 4x2 image: left 2x2 block black and white, right block all red.
    const data = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 200, 0, 0, 255, 200, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 200, 0, 0, 255, 200, 0, 0, 255])
    pixelate(data, 4, 2, 2)
    expect(Array.from(data.slice(0, 4))).toEqual([128, 128, 128, 255])
    expect(Array.from(data.slice(16, 20))).toEqual([128, 128, 128, 255])
    expect(Array.from(data.slice(8, 12))).toEqual([200, 0, 0, 255])
    expect(pixelBlock({ x: 0, y: 0, w: 400, h: 40 })).toBe(12)
    expect(pixelBlock({ x: 0, y: 0, w: 400, h: 200 })).toBe(50)
  })
  it('picks readable text on a colour', () => {
    expect(textOn('#facc15')).toBe('#000000')
    expect(textOn('#dc2626')).toBe('#ffffff')
    expect(textOn('#2563eb')).toBe('#ffffff')
    expect(textOn('#ffffff')).toBe('#000000')
  })
})
