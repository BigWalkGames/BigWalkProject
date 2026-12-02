// Adapted from elpddev/typing-test (https://github.com/elpddev/typing-test),
// Copyright Eyal Lapid, licensed under Apache-2.0 (see ../LICENSE-typing-test.txt).
// Modified: word bank passed in instead of imported, KeyCode replaced with
// KeyboardEvent.key, random pick can now return the last item, space mid-word
// counts as a wrong letter, end of board detected, and helper functions
// consolidated.

import { withStatus, type Letter } from './Letter'
import { createWord, replaceLetter, type Word } from './Word'
import type { SuccessStatus } from './SuccessStatus'

/**
 * `words` alternates real words and single-space words:
 * [word, ' ', word, ' ', ..., word]. Real words sit at even indices.
 * `wordIndex === words.length` means every letter has been typed.
 */
export interface Board {
  words: Word[]
  wordIndex: number
  letterIndex: number
}

export const DEFAULT_WORD_COUNT = 200

export function createBoard(bank: string[], count = DEFAULT_WORD_COUNT): Board {
  return { words: generateWords(bank, count), wordIndex: 0, letterIndex: 0 }
}

export function generateWords(bank: string[], count: number): Word[] {
  const words: Word[] = []
  for (let i = 0; i < count; i += 1) {
    if (i > 0) words.push(createWord(' '))
    words.push(createWord(getRandomItem(bank)))
  }
  return words
}

function getRandomItem<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

export function isFinished(board: Board): boolean {
  return board.wordIndex >= board.words.length
}

export function getCurrentLetter(board: Board): Letter | undefined {
  return board.words[board.wordIndex]?.letters[board.letterIndex]
}

/**
 * Applies one typed character. Returns the same board instance when the key
 * is ignored, so callers can tell a no-op from a real keystroke.
 */
export function typeChar(board: Board, char: string): Board {
  const current = getCurrentLetter(board)
  if (!current) return board

  // Space at the start of a word is ignored (e.g. a double space). Anywhere
  // else in a word it falls through and counts as a wrong letter.
  if (char === ' ' && current.char !== ' ' && board.letterIndex === 0) {
    return board
  }

  const status: SuccessStatus = current.char === char ? 'success' : 'fail'
  const word = board.words[board.wordIndex]
  const next = replaceWordAt(
    board,
    board.wordIndex,
    replaceLetter(word, board.letterIndex, withStatus(current, status)),
  )

  if (board.letterIndex === word.letters.length - 1) {
    return { ...next, wordIndex: board.wordIndex + 1, letterIndex: 0 }
  }
  return { ...next, letterIndex: board.letterIndex + 1 }
}

export function backspace(board: Board): Board {
  if (board.wordIndex === 0 && board.letterIndex === 0) return board

  let wordIndex = board.wordIndex
  let letterIndex = board.letterIndex

  if (letterIndex > 0) {
    letterIndex -= 1
  } else {
    // Step back onto the last letter of the previous word.
    wordIndex -= 1
    letterIndex = board.words[wordIndex].letters.length - 1
  }

  const word = board.words[wordIndex]
  const reset = replaceLetter(
    word,
    letterIndex,
    withStatus(word.letters[letterIndex], 'initial'),
  )
  return { ...replaceWordAt(board, wordIndex, reset), wordIndex, letterIndex }
}

/**
 * How many single Backspaces take the cursor back to the start of the word it is in. In the
 * middle of a word that is back to its first letter; at the start of a word (or on the space
 * after one) it also erases the space and the whole word before it, like Ctrl+Backspace in a
 * text box. 0 at the very start.
 */
export function wordBackspaceCount(board: Board): number {
  let count = 0
  let next = backspace(board)
  while (next !== board) {
    count += 1
    // A real word sits at an even index; letterIndex 0 there is the start of a word.
    if (next.wordIndex % 2 === 0 && next.letterIndex === 0) break
    board = next
    next = backspace(board)
  }
  return count
}

/** The board after `count` single Backspaces (only where the cursor is matters here). */
export function stepBack(board: Board, count: number): Board {
  let next = board
  for (let n = 0; n < count; n += 1) {
    const before = backspace(next)
    if (before === next) break
    next = before
  }
  return next
}

/**
 * Ctrl/Option+Shift+Left or Right: moves the edge of the selection by a word. The selection is
 * `selected` letters back from the cursor (the cursor always sits at the end of what was typed,
 * so a selection can only reach backwards). Left reaches back to the start of the next word,
 * Right pulls the edge back toward the cursor, to the start of the previous word or to nothing.
 */
export function moveSelection(board: Board, selected: number, direction: 'left' | 'right'): number {
  if (direction === 'left') return selected + wordBackspaceCount(stepBack(board, selected))
  let best = 0
  let reached = 0
  let at = board
  while (reached < selected) {
    const step = wordBackspaceCount(at)
    if (step === 0) break
    reached += step
    at = stepBack(at, step)
    if (reached < selected) best = reached
  }
  return best
}

export function countLetters(board: Board, status: SuccessStatus): number {
  let total = 0
  for (const word of board.words) {
    for (const letter of word.letters) {
      if (letter.status === status) total += 1
    }
  }
  return total
}

function replaceWordAt(board: Board, index: number, word: Word): Board {
  const words = [...board.words]
  words[index] = word
  return { ...board, words }
}
