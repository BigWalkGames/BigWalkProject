import { describe, expect, it } from 'vitest'
import { liveStats, ordinal, placeOf, profileOf, raceFraction, resultHeadline, secondsLeft } from './groupRace'

describe('ordinal', () => {
  it('writes places the way people say them', () => {
    expect([1, 2, 3, 4, 8, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '8th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th',
    ])
  })
})

describe('profileOf', () => {
  const profiles = { a: { name: 'Ann_1', picture: 'bear' } }
  it('finds a player, and falls back for an unknown one or an older server', () => {
    expect(profileOf(profiles, 'a')).toEqual({ name: 'Ann_1', picture: 'bear' })
    expect(profileOf(profiles, 'zzz')).toEqual({ name: 'Opponent', picture: null })
    expect(profileOf(undefined, 'a')).toEqual({ name: 'Opponent', picture: null })
    expect(profileOf(profiles, null, { name: 'Friend', picture: null }).name).toBe('Friend')
  })
})

describe('placeOf', () => {
  it('is 1-based and null when not ranked', () => {
    expect(placeOf(['x', 'y', 'z'], 'y')).toBe(2)
    expect(placeOf(['x'], 'q')).toBeNull()
    expect(placeOf(undefined, 'x')).toBeNull()
    expect(placeOf(['x'], null)).toBeNull()
  })
})

describe('resultHeadline', () => {
  it('keeps the 1v1 wording', () => {
    expect(resultHeadline({ winner: 'me' }, 'me', 2)).toBe('You win!')
    expect(resultHeadline({ winner: 'them' }, 'me', 2)).toBe('Opponent wins')
    expect(resultHeadline({ winner: null }, 'me', 2)).toBe("It's a draw")
  })

  it('says the place in a group', () => {
    const ranking = ['a', 'b', 'c', 'd']
    expect(resultHeadline({ winner: 'a', ranking }, 'a', 4)).toBe('You win!')
    expect(resultHeadline({ winner: 'a', ranking }, 'b', 4)).toBe('2nd place')
    expect(resultHeadline({ winner: 'a', ranking }, 'd', 4)).toBe('4th place')
  })

  it('calls a tie for first a draw for the top two, and a place for the rest', () => {
    const ranking = ['a', 'b', 'c']
    expect(resultHeadline({ winner: null, ranking }, 'a', 3)).toBe("It's a draw")
    expect(resultHeadline({ winner: null, ranking }, 'b', 3)).toBe("It's a draw")
    expect(resultHeadline({ winner: null, ranking }, 'c', 3)).toBe('3rd place')
  })

  it('copes with a server that sends no ranking', () => {
    expect(resultHeadline({ winner: 'a' }, 'b', 3)).toBe('Match over')
  })
})

describe('secondsLeft', () => {
  it('counts down from when the server said it, never below 0', () => {
    expect(secondsLeft(10, 1000, 1000)).toBe(10)
    expect(secondsLeft(10, 1000, 4200)).toBe(7)
    expect(secondsLeft(10, 1000, 99000)).toBe(0)
  })
  it('is null when nothing is scheduled', () => {
    expect(secondsLeft(null, 1000, 2000)).toBeNull()
    expect(secondsLeft(undefined, 1000, 2000)).toBeNull()
    expect(secondsLeft(5, undefined, 2000)).toBeNull()
  })
})

describe('liveStats and raceFraction', () => {
  it('waits for a second of typing', () => {
    expect(liveStats(0, 0, 0, 5000)).toBeUndefined()
    expect(liveStats(10, 10, 0, 500)).toBeUndefined()
  })
  it('works out Net WPM and accuracy', () => {
    // 60 keystrokes in one minute = 12 gross WPM, 2 uncorrected errors take off 2.
    expect(liveStats(60, 54, 2, 60_000)).toEqual({ wpm: 10, accuracy: 90 })
  })
  it('keeps the progress between 0 and 1', () => {
    expect(raceFraction(50, 100)).toBe(0.5)
    expect(raceFraction(500, 100)).toBe(1)
    expect(raceFraction(5, 0)).toBe(0)
  })
})
