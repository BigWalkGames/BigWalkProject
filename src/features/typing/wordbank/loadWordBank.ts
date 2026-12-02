import { DEFAULT_CONFIG, buildWordBank, words as bundledWords, type BuiltWordBank, type PlayerData, type Word } from '../../../features/word-engine'
import { supabaseWordBank } from './supabaseWordBank'
import type { LoadedWordBank, WordBankSource, WordBankSourceName } from './types'
import { loadPlayer } from '../player/playerStore'
import { rememberWordBank } from './wordBankDebug'

const DEFAULT_TIMEOUT_MS = 3000

// The word list doesn't change during a session, so fetch it once and reuse it.
let cachedWords: Word[] | null = null

const RECENT_BANK_COUNT = 3

// Words from the last few banks, so consecutive matches prefer new targeted words.
let recentBanks: string[][] = []

/**
 * Builds the next bank with the word engine from `primary`'s word list
 * (Supabase by default). If `primary` errors, times out, or returns no words,
 * the engine uses the word list bundled with the app instead: the same list
 * as the Supabase table (source and license: THIRD_PARTY_NOTICES.md).
 * The word list is cached after the first success; each call still builds a
 * fresh bank from it. Never rejects.
 */
export async function loadWordBank(
  primary: WordBankSource = supabaseWordBank,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<LoadedWordBank> {
  try {
    const list = cachedWords ?? await primary.fetchWords(AbortSignal.timeout(timeoutMs))
    if (list.length > 0) {
      cachedWords = list
      // A player failure only costs personalization, not the Supabase word list.
      const player = await loadPlayer().catch((error) => {
        console.warn('[wordbank] player load failed; using common words only.', error)
        return null
      })
      return recordBank(buildWordBank(list, DEFAULT_CONFIG.bankSize, player, recentWords()), player, primary.name)
    }
    console.warn(`[wordbank] "${primary.name}" returned no words; using the bundled list.`)
  } catch (error) {
    console.warn(`[wordbank] "${primary.name}" failed; using the bundled list.`, error)
  }
  // Player stats also come from Supabase and have no timeout, so the fallback
  // skips them and uses common words only.
  return recordBank(buildWordBank(bundledWords, DEFAULT_CONFIG.bankSize, null, recentWords()), null, 'fallback')
}

function recentWords(): Set<string> {
  return new Set(recentBanks.flat())
}

function recordBank(bank: BuiltWordBank, player: PlayerData | null, source: WordBankSourceName): LoadedWordBank {
  const words = bank.words.map((w) => w.word)
  rememberWordBank(bank, player)
  recentBanks = [...recentBanks, words].slice(-RECENT_BANK_COUNT)
  return { words, source, player }
}
