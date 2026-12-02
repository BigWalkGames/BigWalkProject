import { describe, expect, it } from 'vitest'
import { countOwners, markWord, wordOwners } from './bankMarks'

const ck = new Set(['ck'])
const pl = new Set(['pl'])

describe('markWord', () => {
  it("marks the letters of each player's target bigrams", () => {
    expect(markWord('pick', [ck, pl])).toEqual([
      { char: 'p', owners: [] },
      { char: 'i', owners: [] },
      { char: 'c', owners: [0] },
      { char: 'k', owners: [0] },
    ])
  })

  it('marks a letter for both players when their bigrams meet on it', () => {
    const marked = markWord('lp', [new Set(['lp']), new Set(['lp'])])
    expect(marked.map((m) => m.owners)).toEqual([[0, 1], [0, 1]])
  })

  it('lists a player once for a letter inside two of their bigrams', () => {
    expect(markWord('ckc', [new Set(['ck', 'kc'])])[1]).toEqual({ char: 'k', owners: [0] })
  })
})

describe('wordOwners', () => {
  it('names the players with a target bigram in the word', () => {
    expect(wordOwners('plack', [ck, pl])).toEqual([0, 1])
    expect(wordOwners('the', [ck, pl])).toEqual([])
  })
})

describe('countOwners', () => {
  it('counts words per player and words with every player', () => {
    expect(countOwners(['check', 'play', 'plack', 'the'], [ck, pl])).toEqual({ perPlayer: [2, 2], all: 1 })
  })

  it('never counts "all" with a single player', () => {
    expect(countOwners(['check'], [ck])).toEqual({ perPlayer: [1], all: 0 })
  })
})
