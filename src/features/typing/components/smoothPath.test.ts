import { describe, expect, it } from 'vitest'
import { smoothPath } from './smoothPath'

const numbers = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number)

describe('smoothPath', () => {
  it('is empty for no points and a single move for one', () => {
    expect(smoothPath([])).toBe('')
    expect(smoothPath([{ x: 1, y: 2 }])).toBe('M1,2')
  })

  it('passes through every point', () => {
    const points = [{ x: 0, y: 5 }, { x: 10, y: 0 }, { x: 20, y: 8 }, { x: 30, y: 8 }]
    const n = numbers(smoothPath(points))
    // M x0,y0 then per segment: c1x,c1y c2x,c2y x,y
    expect(n.slice(0, 2)).toEqual([0, 5])
    for (let i = 1; i < points.length; i++) expect(n.slice(2 + (i - 1) * 6 + 4, 2 + i * 6)).toEqual([points[i].x, points[i].y])
  })

  it('never bends past its points (no dip below a 0 count, no bump over a flat run)', () => {
    const points = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 10 }, { x: 30, y: 0 }, { x: 40, y: 0 }]
    const n = numbers(smoothPath(points))
    for (let i = 1; i < points.length; i++) {
      const lo = Math.min(points[i - 1].y, points[i].y)
      const hi = Math.max(points[i - 1].y, points[i].y)
      const [, c1y, , c2y] = n.slice(2 + (i - 1) * 6, 2 + (i - 1) * 6 + 4)
      expect(c1y).toBeGreaterThanOrEqual(lo)
      expect(c1y).toBeLessThanOrEqual(hi)
      expect(c2y).toBeGreaterThanOrEqual(lo)
      expect(c2y).toBeLessThanOrEqual(hi)
    }
  })
})
