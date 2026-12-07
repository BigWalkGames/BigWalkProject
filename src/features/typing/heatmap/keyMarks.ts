import type { Keystroke } from '../stats/types'

/** Letters on one key that were typed wrong this match. */
export interface KeyMarks {
  /** Still wrong at the end (the last attempt at that letter was wrong). */
  left: number
  /** Typed wrong, then erased and typed right. */
  fixed: number
}

/**
 * Per expected key: how many of its letters were left wrong or fixed. Each letter on
 * the board is judged by its last attempt. Keys never typed wrong are left out.
 */
export function keyMarks(keystrokes: Keystroke[]): Record<string, KeyMarks> {
  const letters = new Map<string, { expected: string, missed: boolean, last: boolean }>()
  for (const k of keystrokes) {
    const position = `${k.wordIndex}:${k.letterIndex}`
    const letter = letters.get(position)
    letters.set(position, { expected: k.expected, missed: (letter?.missed ?? false) || !k.correct, last: k.correct })
  }

  const marks: Record<string, KeyMarks> = {}
  for (const { expected, missed, last } of letters.values()) {
    if (!missed) continue
    const key = (marks[expected] ??= { left: 0, fixed: 0 })
    if (last) key.fixed += 1
    else key.left += 1
  }
  return marks
}
