import { describe, expect, it } from 'vitest'
import { backspace, createBoard, typeChar, type Board } from './Board'
import { isCorrected } from './Letter'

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
