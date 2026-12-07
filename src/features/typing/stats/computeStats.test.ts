import { describe, expect, it } from 'vitest'
import { computeBigramLatencies, computeBigramLatency } from './computeStats'
import type { Keystroke } from './types'

// One forward keystroke at time t (ms).
const k = (expected: string, t: number, letterIndex: number, correct = true, wordIndex = 0): Keystroke =>
  ({ expected, typed: correct ? expected : 'x', correct, t, wordIndex, letterIndex })

describe('computeBigramLatencies', () => {
  it('averages the time between the two letters of each clean bigram', () => {
    const log = [k('t', 0, 0), k('h', 100, 1), k('e', 250, 2), k('t', 1000, 0, true, 2), k('h', 1140, 1, true, 2), k('e', 1300, 2, true, 2)]
    expect(computeBigramLatencies(log)).toEqual({ th: 120, he: 155 })
  })

  it('leaves out attempts where either letter was wrong', () => {
    const log = [k('t', 0, 0), k('h', 100, 1, false), k('e', 300, 2)]
    expect(computeBigramLatencies(log)).toEqual({})
  })

  it('with includeMisses, times every attempt, so a bigram never typed cleanly still gets a time', () => {
    const log = [k('t', 0, 0), k('h', 100, 1, false), k('e', 300, 2)]
    expect(computeBigramLatencies(log, true)).toEqual({ th: 100, he: 200 })
  })

  it('agrees with the overall average when each bigram is typed once', () => {
    const log = [k('t', 0, 0), k('h', 100, 1), k('e', 250, 2), k('n', 400, 3)]
    const perPair = Object.values(computeBigramLatencies(log))
    expect(computeBigramLatency(log)).toBeCloseTo(perPair.reduce((a, b) => a + b, 0) / perPair.length)
  })
})
