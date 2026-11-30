import { getSupabase } from '../../../lib/supabase'
import type { Word } from '../../../features/word-engine'
import type { WordBankSource } from './types'

const WORDS_TABLE = 'words'
// const WORD_COLUMN = 'word'
const PAGE_SIZE = 1000

// One row of public.words (db/words/schema.sql). The Supabase client has no
// generated types, so rows come back untyped; this is what they contain.
interface WordRow {
  rank: number
  word: string
  length: number
  letters: string
  letter_mask: number
  hand: Word['hand']
  bigrams: string[]
  alternation_count: number
  roll_count: number
  row_jump_count: number
  same_finger_count: number
  repeat_count: number
}

export const supabaseWordBank: WordBankSource = {
  name: 'supabase',

  async fetchWords(signal) {
    const rows: WordRow[] = []
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await getSupabase()
        .from(WORDS_TABLE)
        .select('*')
        .order('rank')
        .range(from, from + PAGE_SIZE - 1)
        .abortSignal(signal)

      if (error) throw error

      rows.push(...data)
      if (data.length < PAGE_SIZE) break
    }

    return rows.map((r): Word => ({
      rank: r.rank,
      word: r.word,
      length: r.length,
      letters: r.letters,
      letterMask: r.letter_mask,
      hand: r.hand,
      bigrams: r.bigrams,
      alternationCount: r.alternation_count,
      rollCount: r.roll_count,
      rowJumpCount: r.row_jump_count,
      sameFingerCount: r.same_finger_count,
      repeatCount: r.repeat_count,
    }))
  },
}

export async function loadWords(): Promise<Word[]> {
  const rows = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await getSupabase()
      .from('words')
      .select('*')
      .order('rank')
      .range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE_SIZE) break
  }
  return rows.map((r) => ({
    rank: r.rank,
    word: r.word,
    length: r.length,
    letters: r.letters,
    letterMask: r.letter_mask,
    hand: r.hand,
    bigrams: r.bigrams,
    alternationCount: r.alternation_count,
    rollCount: r.roll_count,
    rowJumpCount: r.row_jump_count,
    sameFingerCount: r.same_finger_count,
    repeatCount: r.repeat_count,
  }))
}
