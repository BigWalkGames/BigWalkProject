import { describe, expect, it } from 'vitest'
import type { Keystroke } from '../stats/types'
import { keyMarks } from './keyMarks'

// One forward keystroke on word 0 (backspaces aren't logged).
const k = (expected: string, typed: string, letterIndex: number, wordIndex = 0): Keystroke =>
  ({ expected, typed, correct: expected === typed, t: 0, wordIndex, letterIndex })

describe('keyMarks', () => {
  it('counts a letter typed wrong, then retyped right, as fixed on its key', () => {
    // "cat": c, x (wrong a), backspace, a, t
    expect(keyMarks([k('c', 'c', 0), k('a', 'x', 1), k('a', 'a', 1), k('t', 't', 2)])).toEqual({ a: { left: 0, fixed: 1 } })
  })

  it('counts a letter still wrong at the end as left wrong', () => {
    // "cat": c, x (wrong a), t
    expect(keyMarks([k('c', 'c', 0), k('a', 'x', 1), k('t', 't', 2)])).toEqual({ a: { left: 1, fixed: 0 } })
  })

  it('judges a letter by its last attempt, however many tries it took', () => {
    expect(keyMarks([k('a', 'x', 0), k('a', 'y', 0), k('a', 'a', 0)])).toEqual({ a: { left: 0, fixed: 1 } })
    expect(keyMarks([k('a', 'x', 0), k('a', 'a', 0), k('a', 'y', 0)])).toEqual({ a: { left: 1, fixed: 0 } })
  })

  it('adds up every letter on the same key', () => {
    const log = [k('a', 'x', 0), k('a', 'a', 0), k('a', 'q', 0, 2)]
    expect(keyMarks(log)).toEqual({ a: { left: 1, fixed: 1 } })
  })

  it('leaves out keys that were never missed', () => {
    expect(keyMarks([k('c', 'c', 0), k('a', 'a', 1)])).toEqual({})
  })
})
