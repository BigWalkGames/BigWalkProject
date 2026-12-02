import { describe, expect, it } from 'vitest'
import { ARROW_BEND, ARROW_BEND_MAX, ARROW_BEND_MIN, arrowBend } from './arrowShape'

describe('arrowBend', () => {
  it('bends a bigram as fast as the match average by the base amount', () => {
    expect(arrowBend(150, 150)).toBeCloseTo(ARROW_BEND)
  })

  it('bends faster bigrams less (straighter) and slower ones more (rounder)', () => {
    expect(arrowBend(100, 150)).toBeLessThan(ARROW_BEND)
    expect(arrowBend(200, 150)).toBeGreaterThan(ARROW_BEND)
  })

  it('stays within the min and max bend', () => {
    expect(arrowBend(1, 150)).toBe(ARROW_BEND_MIN)
    expect(arrowBend(10_000, 150)).toBe(ARROW_BEND_MAX)
  })

  it('uses the base bend without a latency to compare', () => {
    expect(arrowBend(undefined, 150)).toBe(ARROW_BEND)
    expect(arrowBend(120, null)).toBe(ARROW_BEND)
  })
})
