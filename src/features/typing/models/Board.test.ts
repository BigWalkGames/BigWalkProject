import { describe, expect, it } from 'vitest'
import { backspace, createBoard, moveSelection, stepBack, typeChar, wordBackspaceCount, type Board } from './Board'
import { isCorrected } from './Letter'
import { boardFromWords } from '../../versus/boardFromWords'

const text = (board: ReturnType<typeof createBoard>) =>
  board.words.map((w) => w.letters.map((l) => l.char).join(''))

describe('createBoard', () => {
  it('lays out every bank word once, in order, with spaces between', () => {
    const board = createBoard(['alpha', 'beta', 'gamma'])

    expect(text(board)).toEqual(['alpha', ' ', 'beta', ' ', 'gamma'])
    expect(board).toMatchObject({ wordIndex: 0, letterIndex: 0 })
  })
})

describe('corrected letters', () => {
  const type = (board: Board, keys: string) => [...keys].reduce(typeChar, board)
  const firstWord = (board: Board) => board.words[0].letters

  it('marks a letter typed wrong, erased and retyped right as corrected', () => {
    const board = type(backspace(type(createBoard(['cat']), 'cx')), 'at')

    expect(firstWord(board).map((l) => l.status)).toEqual(['success', 'success', 'success'])
    expect(firstWord(board).map(isCorrected)).toEqual([false, true, false])
  })

  it('leaves letters typed right the first time uncorrected', () => {
    expect(firstWord(type(createBoard(['cat']), 'cat')).map(isCorrected)).toEqual([false, false, false])
  })

  it('does not call a letter that is still wrong corrected', () => {
    const board = type(createBoard(['cat']), 'cxt')
    expect(firstWord(board)[1]).toMatchObject({ status: 'fail', missed: true })
    expect(isCorrected(firstWord(board)[1])).toBe(false)
  })

  it('remembers the miss through several backspaces and retypes', () => {
    const board = type(backspace(backspace(type(createBoard(['cat']), 'cx'))), 'cat')
    expect(firstWord(board).map(isCorrected)).toEqual([false, true, false])
  })
})

function typed(board: Board, text: string): Board {
  return [...text].reduce(typeChar, board)
}

/** Applies the whole-word Backspace the way the typing code does: one Backspace at a time. */
function eraseWord(board: Board): Board {
  let next = board
  for (let n = wordBackspaceCount(board); n > 0; n -= 1) next = backspace(next)
  return next
}

describe('wordBackspaceCount', () => {
  const start = () => boardFromWords(['hello', 'world', 'again'])

  it('is 0 at the very start', () => {
    expect(wordBackspaceCount(start())).toBe(0)
  })

  it('erases back to the start of the word you are in', () => {
    const board = typed(start(), 'hel')
    expect(wordBackspaceCount(board)).toBe(3)
    const after = eraseWord(board)
    expect(after.wordIndex).toBe(0)
    expect(after.letterIndex).toBe(0)
  })

  it('at the start of a word, erases the space and the whole word before it', () => {
    const board = typed(start(), 'hello ')
    expect(wordBackspaceCount(board)).toBe(6) // the space and "hello"
    const after = eraseWord(board)
    expect(after.wordIndex).toBe(0)
    expect(after.letterIndex).toBe(0)
  })

  it('works with a half-typed second word', () => {
    const board = typed(start(), 'hello wo')
    expect(wordBackspaceCount(board)).toBe(2) // just "wo"
    const after = eraseWord(board)
    expect(after.wordIndex).toBe(2)
    expect(after.letterIndex).toBe(0)
  })

  it('puts erased letters back to untyped', () => {
    const after = eraseWord(typed(start(), 'hexlo'))
    expect(after.words[0].letters.every((letter) => letter.status === 'initial')).toBe(true)
  })
})

describe('moveSelection', () => {
  const board = typed(boardFromWords(['hello', 'world', 'again']), 'hello wor')

  it('Left selects the word being typed, then one more word at a time', () => {
    const first = moveSelection(board, 0, 'left')
    expect(first).toBe(3) // "wor"
    const second = moveSelection(board, first, 'left')
    expect(second).toBe(9) // "hello wor"
  })

  it('stops at the start of the text', () => {
    expect(moveSelection(board, 9, 'left')).toBe(9)
  })

  it('Right pulls the selection back toward the cursor', () => {
    expect(moveSelection(board, 9, 'right')).toBe(3)
    expect(moveSelection(board, 3, 'right')).toBe(0)
    expect(moveSelection(board, 0, 'right')).toBe(0)
  })

  it('removing the selection puts the cursor at its start', () => {
    const after = stepBack(board, moveSelection(board, 0, 'left'))
    expect(after.wordIndex).toBe(2)
    expect(after.letterIndex).toBe(0)
  })
})
