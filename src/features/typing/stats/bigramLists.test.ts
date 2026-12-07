import { describe, expect, it } from 'vitest'
import { bigramMisses, compareToLifetime, MIN_LIFETIME_SAMPLES, pickBigramLists, pickImproved, pickTrendBigrams, type BigramComparison } from './bigramLists'
import type { BigramStats, Keystroke } from './types'

const stats = (attempts: number, correct: number): BigramStats => ({ attempts, correct, accuracy: correct / attempts })
const names = (entries: [string, BigramStats][]) => entries.map(([pair]) => pair)

describe('bigramMisses', () => {
  it('counts attempts that were not clean', () => {
    expect(bigramMisses(stats(6, 3))).toBe(3)
    expect(bigramMisses(stats(4, 4))).toBe(0)
  })
})

describe('pickBigramLists', () => {
  it('lists the most-missed bigrams first in Worst, even when another has a lower accuracy', () => {
    const { worst } = pickBigramLists({ th: stats(6, 3), qu: stats(1, 0), he: stats(5, 3) }, 5)
    // th missed 3 (50%), he missed 2 (60%), qu missed 1 (0%)
    expect(names(worst)).toEqual(['th', 'he', 'qu'])
  })

  it('breaks a tie in misses by the lower accuracy, then A to Z', () => {
    const { worst } = pickBigramLists({ ab: stats(4, 2), cd: stats(2, 0), ef: stats(4, 2) }, 5)
    expect(names(worst)).toEqual(['cd', 'ab', 'ef'])
  })

  it('keeps clean bigrams out of Worst', () => {
    const { worst } = pickBigramLists({ th: stats(3, 3), he: stats(2, 1) }, 5)
    expect(names(worst)).toEqual(['he'])
  })

  it('caps Worst at the list size', () => {
    const many = Object.fromEntries(['ab', 'cd', 'ef', 'gh'].map((p, i) => [p, stats(5, i)]))
    expect(pickBigramLists(many, 3).worst).toHaveLength(3)
  })

  it('fills Best with the highest-accuracy bigrams not already in Worst, lowest to highest', () => {
    const { best, worst } = pickBigramLists({ th: stats(4, 4), he: stats(3, 3), in: stats(5, 4), qu: stats(2, 0), an: stats(5, 3) }, 2)
    expect(names(worst)).toEqual(['qu', 'an'])  // both missed twice: lower accuracy first
    // Equal accuracy: the bigram typed more often comes first.
    expect(names(best)).toEqual(['th', 'he'])
  })
})

// Keystrokes for one word, typed in order: [expected, typed] per letter position.
function typed(letters: [string, string][], wordIndex = 0): Keystroke[] {
  return letters.map(([expected, key], letterIndex) =>
    ({ expected, typed: key, correct: expected === key, t: 0, wordIndex, letterIndex }))
}
const lifetime = (errorRate: number, samples = 20) => ({ ewmaErrorRate: errorRate, errorSamples: samples })

describe('compareToLifetime', () => {
  it("compares this match's accuracy to the lifetime average, in accuracy points", () => {
    // "the" twice: "th" right both times, "he" wrong once.
    const log = [...typed([['t', 't'], ['h', 'h'], ['e', 'e']]), ...typed([['t', 't'], ['h', 'h'], ['e', 'x']], 2)]
    const result = compareToLifetime(log, { th: lifetime(0.2), he: lifetime(0.1) })
    expect(result.th).toMatchObject({ attempts: 2, accuracy: 1, lifetime: 0.8 })
    expect(result.th.change).toBeCloseTo(0.2)
    expect(result.he).toMatchObject({ attempts: 2, accuracy: 0.5, lifetime: 0.9 })
    expect(result.he.change).toBeCloseTo(-0.4)
  })

  it("counts like the word engine: a pair isn't judged when its first letter was wrong", () => {
    // "the" with t wrong: "th" isn't judged (its first letter was wrong); "he" is (h was right).
    const log = typed([['t', 'x'], ['h', 'h'], ['e', 'e']])
    const result = compareToLifetime(log, { th: lifetime(0.1), he: lifetime(0.1) })
    expect(result.th).toBeUndefined()
    expect(result.he).toMatchObject({ attempts: 1, accuracy: 1 })
  })

  it(`skips pairs with fewer than ${MIN_LIFETIME_SAMPLES} lifetime samples, or none`, () => {
    const log = typed([['t', 't'], ['h', 'h'], ['e', 'e']])
    const result = compareToLifetime(log, { th: lifetime(0.1, MIN_LIFETIME_SAMPLES - 1) })
    expect(result).toEqual({})
  })
})

describe('pickImproved', () => {
  const row = (pair: string, attempts: number, change: number) =>
    ({ pair, attempts, accuracy: 0.9, lifetime: 0.9 - change, change })

  it('lists pairs at least 5 points over their lifetime average, biggest gain first', () => {
    const comparisons = { th: row('th', 3, 0.1), he: row('he', 3, 0.3), in: row('in', 3, 0.04) }
    expect(pickImproved(comparisons, [], 5).map((c) => c.pair)).toEqual(['he', 'th'])
  })

  it('needs at least 2 attempts this match', () => {
    expect(pickImproved({ th: row('th', 1, 0.5) }, [], 5)).toEqual([])
  })

  it('leaves out pairs already shown as missed, and caps the list', () => {
    const comparisons = { th: row('th', 3, 0.2), he: row('he', 3, 0.3), an: row('an', 3, 0.1) }
    expect(pickImproved(comparisons, ['he'], 1).map((c) => c.pair)).toEqual(['th'])
  })
})

describe('pickTrendBigrams', () => {
  const cmp = (pair: string, change: number): BigramComparison => ({ pair, attempts: 4, accuracy: 0.5 + change, lifetime: 0.5, change })
  const comparisons = Object.fromEntries([cmp('th', -0.3), cmp('he', 0.002), cmp('an', -0.1), cmp('re', -0.2)].map((c) => [c.pair, c]))

  it('takes improvements first, at most 3', () => {
    const improved = [cmp('on', 0.3), cmp('in', 0.2), cmp('er', 0.1), cmp('es', 0.05)]
    expect(pickTrendBigrams(improved, ['th'], comparisons).map((c) => c.pair)).toEqual(['on', 'in', 'er'])
  })

  it('fills the rest with missed bigrams that went down, in the missed order', () => {
    const picked = pickTrendBigrams([cmp('on', 0.3)], ['an', 'th', 're'], comparisons)
    expect(picked.map((c) => c.pair)).toEqual(['on', 'an', 'th'])
  })

  it('skips missed bigrams with no comparison or no drop (rounds to ±0%)', () => {
    expect(pickTrendBigrams([], ['zz', 'he', 're'], comparisons).map((c) => c.pair)).toEqual(['re'])
  })
})
