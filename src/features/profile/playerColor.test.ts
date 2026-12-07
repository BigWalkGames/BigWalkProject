import { beforeEach, describe, expect, it } from 'vitest'
import { colorStyle, getPlayerColor, isPlayerColorId, playerColor, PLAYER_COLORS, setPlayerColor } from './playerColor'

describe('player color', () => {
  beforeEach(() => {
    setPlayerColor('u1', null)
    setPlayerColor('local', null)
  })

  it('knows the colors the server accepts', () => {
    expect(PLAYER_COLORS.map((c) => c.id)).toEqual(['orange', 'purple', 'blue', 'teal', 'green', 'pink', 'red', 'gold'])
    expect(isPlayerColorId('purple')).toBe(true)
    expect(isPlayerColorId('#fff')).toBe(false)
  })

  it('falls back to orange for none or an unknown id', () => {
    expect(playerColor(null).id).toBe('orange')
    expect(playerColor('chartreuse').id).toBe('orange')
    expect(colorStyle('purple')['--player-color']).toBe('#8a5fd0')
    expect(colorStyle(null)).toEqual({})
    expect(colorStyle('chartreuse')).toEqual({})
  })

  it('saves a color per account, guests included, and clears it with null', () => {
    setPlayerColor('u1', 'blue')
    setPlayerColor('local', 'pink')
    expect(getPlayerColor('u1')).toBe('blue')
    expect(getPlayerColor('local')).toBe('pink')
    setPlayerColor('u1', null)
    expect(getPlayerColor('u1')).toBeNull()
    expect(getPlayerColor('local')).toBe('pink')
  })
})
