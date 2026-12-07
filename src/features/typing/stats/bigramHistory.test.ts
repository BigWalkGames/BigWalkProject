import { describe, expect, it } from 'vitest'
import { toBigramTrends, type BigramHistoryRow } from './bigramHistory'

const row = (match_time: string, bigram: string, hits: number, misses: number): BigramHistoryRow =>
  ({ match_time, bigram, hits, misses })

describe('toBigramTrends', () => {
  const rows = [
    row('2026-12-01T10:00:00Z', 'th', 3, 1), row('2026-12-01T10:00:00Z', 'he', 0, 0),
    row('2026-12-01T11:00:00Z', 'th', 2, 0), row('2026-12-01T11:00:00Z', 'he', 1, 1),
  ]

  it('gives one point per match, oldest first, for each bigram in the order asked', () => {
    const trends = toBigramTrends(rows, ['he', 'th'])
    expect(trends.matches).toBe(2)
    expect(trends.series.map((s) => s.pair)).toEqual(['he', 'th'])
  })

  it('counts times typed per match, 0 when the bigram was not typed', () => {
    const [he, th] = toBigramTrends(rows, ['he', 'th']).series
    expect(th.attempts).toEqual([4, 2])
    expect(he.attempts).toEqual([0, 2])
  })

  it('handles no history', () => {
    expect(toBigramTrends([], ['th'])).toEqual({ matches: 0, series: [{ pair: 'th', attempts: [] }] })
  })
})
