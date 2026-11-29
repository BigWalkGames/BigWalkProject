import { beforeEach, describe, expect, it } from 'vitest'
import { getPlayerPattern, isPlayerPatternId, patternFill, PLAYER_PATTERNS, setPlayerPattern } from './playerPattern'
import { accentHex, colorStyle } from './playerColor'

describe('player pattern', () => {
  beforeEach(() => setPlayerPattern('u1', { pattern: null, accent: null }))

  it('has the patterns the server accepts', () => {
    expect(PLAYER_PATTERNS.map((p) => p.id)).toEqual(['dots', 'stripes', 'diagonal', 'checks'])
    expect(isPlayerPatternId('dots')).toBe(true)
    expect(isPlayerPatternId('<b>')).toBe(false)
  })

  it('draws a plain color, or marks over it', () => {
    expect(patternFill(null, '#d4619a', '#000')).toBe('#d4619a')
    expect(patternFill('mystery', '#d4619a', '#000')).toBe('#d4619a')
    expect(patternFill('dots', '#d4619a', '#000')).toContain('#d4619a')
    expect(patternFill('dots', '#d4619a', '#000')).toContain('radial-gradient')
    expect(patternFill('stripes', '#d4619a', '#000')).toContain('repeating-linear-gradient(90deg')
  })

  it('sets the fill only when there is a pattern', () => {
    expect(colorStyle('pink')['--player-fill']).toBeUndefined()
    expect(colorStyle('pink', 'dots', 'black')['--player-fill']).toContain('radial-gradient')
    expect(colorStyle(null, 'dots', 'black')).toEqual({})
  })

  it('marks default to black; black, white and any highlight color work', () => {
    expect(accentHex(null)).toBe('#1c1410')
    expect(accentHex('white')).toBe('#ffffff')
    expect(accentHex('teal')).toBe('#2f9c8f')
  })

  it('saves a look per account and keeps what was not changed', () => {
    setPlayerPattern('u1', { pattern: 'dots' })
    setPlayerPattern('u1', { accent: 'white' })
    expect(getPlayerPattern('u1')).toEqual({ pattern: 'dots', accent: 'white' })
    expect(getPlayerPattern('someone-else')).toEqual({ pattern: null, accent: null })
  })
})
