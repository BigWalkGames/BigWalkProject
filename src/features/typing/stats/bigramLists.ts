import type { BigramStats } from './types'

type Entry = [string, BigramStats]

/** Attempts at a bigram that weren't clean (either letter wrong). */
export function bigramMisses(stats: BigramStats): number {
  return stats.attempts - stats.correct
}

/** Lowest accuracy first; ties go to the bigram typed more often, then A-Z. */
function byAccuracyAscending([a, x]: Entry, [b, y]: Entry): number {
  return x.accuracy - y.accuracy || y.attempts - x.attempts || a.localeCompare(b)
}

/** Most misses first; ties go to the lower accuracy, then A-Z. */
function byMissesDescending([a, x]: Entry, [b, y]: Entry): number {
  return bigramMisses(y) - bigramMisses(x) || x.accuracy - y.accuracy || a.localeCompare(b)
}

/**
 * The results screen's Bigrams lists. Worst: up to `size` missed bigrams, most misses
 * first. Best: up to `size` of the rest with the highest accuracy, read lowest to
 * highest. A bigram never shows in both.
 */
export function pickBigramLists(bigrams: Record<string, BigramStats>, size: number): { best: Entry[], worst: Entry[] } {
  const entries = Object.entries(bigrams)
  const worst = entries.filter(([, s]) => bigramMisses(s) > 0).sort(byMissesDescending).slice(0, size)
  const best = entries.filter((entry) => !worst.includes(entry)).sort(byAccuracyAscending).slice(-size)
  return { best, worst }
}
