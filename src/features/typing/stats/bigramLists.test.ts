import { describe, expect, it } from 'vitest'
import { bigramMisses, pickBigramLists } from './bigramLists'
import type { BigramStats } from './types'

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
