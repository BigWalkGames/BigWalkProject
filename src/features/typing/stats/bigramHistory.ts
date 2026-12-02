import { getSupabase } from '../../../lib/supabase'

/** How many of the player's latest matches the results screen's bigram chart covers. */
export const BIGRAM_HISTORY_MATCHES = 10

/** One bigram in one match, from get_my_bigram_history. hits and misses are 0 when the bigram didn't come up. */
export interface BigramHistoryRow {
  match_time: string
  bigram: string
  hits: number
  misses: number
}

export interface BigramTrend {
  pair: string
  /** Times typed in each match, oldest first. */
  attempts: number[]
}

export interface BigramTrends {
  /** Number of matches covered, oldest first in every series. */
  matches: number
  series: BigramTrend[]
}

/** The signed-in player's hits and misses on `bigrams` in their latest matches. */
export async function fetchBigramHistory(bigrams: string[]): Promise<BigramHistoryRow[]> {
  const { data, error } = await getSupabase().rpc('get_my_bigram_history', {
    p_bigrams: bigrams,
    p_matches: BIGRAM_HISTORY_MATCHES,
  })
  if (error) throw error
  return (data ?? []) as BigramHistoryRow[]
}

/** Turns history rows into one series per pair, in the order of `pairs`, matches oldest first. */
export function toBigramTrends(rows: BigramHistoryRow[], pairs: string[]): BigramTrends {
  const times = [...new Set(rows.map((r) => r.match_time))].sort()
  const index = new Map(times.map((t, i) => [t, i]))
  const series = pairs.map((pair) => {
    const attempts: number[] = times.map(() => 0)
    for (const r of rows) {
      if (r.bigram === pair) attempts[index.get(r.match_time)!] += r.hits + r.misses
    }
    return { pair, attempts }
  })
  return { matches: times.length, series }
}
