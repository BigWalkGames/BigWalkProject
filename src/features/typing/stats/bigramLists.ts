import { bigramPairs } from './computeStats'
import type { BigramStats, Keystroke } from './types'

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

/** A bigram's saved stats from before this match (the word engine's weighted averages). */
export interface LifetimeBigram {
  ewmaErrorRate: number
  errorSamples: number
}

/** One bigram this match, against its lifetime average. Accuracies run 0 to 1. */
export interface BigramComparison {
  pair: string
  attempts: number
  accuracy: number
  lifetime: number
  /** accuracy - lifetime: above 0 is better than usual. */
  change: number
}

/** Lifetime samples a bigram needs before it's compared; fewer is mostly noise. */
export const MIN_LIFETIME_SAMPLES = 5
/** Improved needs a bigram typed at least this often this match... */
const IMPROVED_MIN_ATTEMPTS = 2
/** ...and at least this far over its lifetime accuracy. */
const IMPROVED_MIN_CHANGE = 0.05

/**
 * This match's accuracy on each bigram, compared to its lifetime average. Counted the
 * way the word engine counts its averages, so the two match: an attempt is a letter
 * typed after the bigram's first letter was typed right, and it's correct if that
 * letter was right too. Bigrams with too few lifetime samples are left out.
 */
export function compareToLifetime(
  keystrokes: Keystroke[],
  lifetime: Record<string, LifetimeBigram>,
): Record<string, BigramComparison> {
  const counts = new Map<string, { attempts: number, correct: number }>()
  for (const [prev, curr] of bigramPairs(keystrokes)) {
    if (!prev.correct) continue
    const pair = prev.expected + curr.expected
    const count = counts.get(pair) ?? { attempts: 0, correct: 0 }
    counts.set(pair, { attempts: count.attempts + 1, correct: count.correct + (curr.correct ? 1 : 0) })
  }

  const comparisons: Record<string, BigramComparison> = {}
  for (const [pair, { attempts, correct }] of counts) {
    const saved = lifetime[pair]
    if (!saved || saved.errorSamples < MIN_LIFETIME_SAMPLES) continue
    const accuracy = correct / attempts
    const usual = 1 - saved.ewmaErrorRate
    comparisons[pair] = { pair, attempts, accuracy, lifetime: usual, change: accuracy - usual }
  }
  return comparisons
}

/** Up to `size` bigrams that beat their lifetime average this match, biggest gain first. */
export function pickImproved(
  comparisons: Record<string, BigramComparison>,
  exclude: string[],
  size: number,
): BigramComparison[] {
  return Object.values(comparisons)
    .filter((c) => c.attempts >= IMPROVED_MIN_ATTEMPTS && c.change >= IMPROVED_MIN_CHANGE && !exclude.includes(c.pair))
    .sort((a, b) => b.change - a.change || a.pair.localeCompare(b.pair))
    .slice(0, size)
}

/** Bigrams the results screen's trend chart follows. */
export const TREND_BIGRAMS = 3

/**
 * The bigrams for the trend chart: up to `size` of this match's changes, improvements
 * first (`improved`, biggest gain first), then `missed` bigrams that went down against
 * their lifetime average (by at least a rounded point), in the order given.
 */
export function pickTrendBigrams(
  improved: BigramComparison[],
  missed: string[],
  comparisons: Record<string, BigramComparison>,
  size = TREND_BIGRAMS,
): BigramComparison[] {
  const decreases = missed
    .map((pair) => comparisons[pair])
    .filter((c): c is BigramComparison => c !== undefined && Math.round(c.change * 100) < 0)
  return [...improved, ...decreases].slice(0, size)
}
