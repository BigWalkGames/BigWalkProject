import { computeNetWpm } from '../typing/stats/computeStats'

/**
 * Small pure helpers for races with more than two players (Custom Game with a higher limit,
 * and Party): names, places, the headline, and the numbers shown in the player list.
 */

/** What other players see of someone: a name and a profile picture id (null = the default). */
export type PlayerProfile = {
  name: string
  picture: string | null
  /** Highlight color id (Custom Game groups only). */
  color?: string | null
  /** A member's pattern and the color of its marks. */
  pattern?: string | null
  accent?: string | null
}

export const FALLBACK_PROFILE: PlayerProfile = { name: 'Opponent', picture: null }

/** The profile for a session id, or `fallback` when the server did not send one (an older server). */
export function profileOf(
  profiles: Record<string, PlayerProfile> | undefined,
  id: string | null | undefined,
  fallback: PlayerProfile = FALLBACK_PROFILE,
): PlayerProfile {
  return (id && profiles?.[id]) || fallback
}

/** 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 4 -> "4th", 11 -> "11th", 22 -> "22nd". */
export function ordinal(n: number): string {
  const lastTwo = n % 100
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`
  switch (n % 10) {
    case 1: return `${n}st`
    case 2: return `${n}nd`
    case 3: return `${n}rd`
    default: return `${n}th`
  }
}

/** 1-based place of a player in the server's ranking, or null if they are not in it. */
export function placeOf(ranking: string[] | undefined, id: string | null | undefined): number | null {
  if (!ranking || !id) return null
  const index = ranking.indexOf(id)
  return index === -1 ? null : index + 1
}

/**
 * The line above the results. A 1v1 keeps its wording; a group says the place.
 * `ranking` comes from the server (best first); without it (an older server) a group
 * falls back to the winner or loser wording.
 */
export function resultHeadline(
  result: { winner: string | null; ranking?: string[] },
  sessionId: string | null,
  playerCount: number,
): string {
  if (playerCount <= 2) {
    if (result.winner === null) return "It's a draw"
    return result.winner === sessionId ? 'You win!' : 'Opponent wins'
  }
  if (result.winner !== null && result.winner === sessionId) return 'You win!'
  const place = placeOf(result.ranking, sessionId)
  if (result.winner === null && (place === null || place <= 2)) return "It's a draw"
  return place === null ? 'Match over' : `${ordinal(place)} place`
}

/** Seconds left before a Party race starts, counted down from when the server said so. Null: not scheduled. */
export function secondsLeft(
  startsInSeconds: number | null | undefined,
  receivedAt: number | undefined,
  now: number,
): number | null {
  if (startsInSeconds === null || startsInSeconds === undefined || receivedAt === undefined) return null
  return Math.max(0, Math.ceil(startsInSeconds - (now - receivedAt) / 1000))
}

/** Live numbers for one player in the list: the same Net WPM and accuracy the cards use. */
export function liveStats(
  typed: number,
  correct: number,
  errors: number,
  elapsedMs: number,
): { wpm: number; accuracy: number } | undefined {
  if (typed === 0 || elapsedMs < 1000) return undefined
  return { wpm: Math.round(computeNetWpm(typed, errors, elapsedMs)), accuracy: Math.round((correct / typed) * 100) }
}

/** How far along the text a player is, 0 to 1. */
export function raceFraction(correct: number, totalChars: number): number {
  if (totalChars <= 0) return 0
  return Math.min(1, Math.max(0, correct / totalChars))
}
