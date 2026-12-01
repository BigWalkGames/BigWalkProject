import { describe, expect, it } from 'vitest'
import { createBoard } from './Board'

const text = (board: ReturnType<typeof createBoard>) =>
  board.words.map((w) => w.letters.map((l) => l.char).join(''))

describe('createBoard', () => {
  it('lays out every bank word once, in order, with spaces between', () => {
    const board = createBoard(['alpha', 'beta', 'gamma'])

    expect(text(board)).toEqual(['alpha', ' ', 'beta', ' ', 'gamma'])
    expect(board).toMatchObject({ wordIndex: 0, letterIndex: 0 })
  })
})
