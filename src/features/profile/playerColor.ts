import { useSyncExternalStore } from 'react'
import { DEFAULT_ACCENT, PATTERN_EXTRA_COLORS, patternFill } from './playerPattern'

/**
 * The highlight color a player picks for a Custom Game with more than two players. Everyone
 * sees it on that player's row in the lobby, the race and the results, and no two players in
 * a room have the same one (the server hands out a free color if yours is taken). 1v1 games
 * and the public Party have no colors.
 *
 * Keep the ids in step with PLAYER_COLOR_IDS on the server (src/playerProfiles.ts).
 * `hex` is the main color; `ink` is readable text on top of it.
 */
export const PLAYER_COLORS = [
  { id: 'orange', label: 'Orange', hex: '#d98e36', ink: '#1c1410' },
  { id: 'purple', label: 'Purple', hex: '#8a5fd0', ink: '#ffffff' },
  { id: 'blue', label: 'Blue', hex: '#3f7fc4', ink: '#ffffff' },
  { id: 'teal', label: 'Teal', hex: '#2f9c8f', ink: '#ffffff' },
  { id: 'green', label: 'Green', hex: '#5c9a3a', ink: '#ffffff' },
  { id: 'pink', label: 'Pink', hex: '#d4619a', ink: '#ffffff' },
  { id: 'red', label: 'Red', hex: '#c8503f', ink: '#ffffff' },
  { id: 'gold', label: 'Gold', hex: '#c9a227', ink: '#1c1410' },
] as const

export type PlayerColorId = (typeof PLAYER_COLORS)[number]['id']

export const DEFAULT_PLAYER_COLOR: PlayerColorId = 'orange'

const BY_ID = new Map<string, (typeof PLAYER_COLORS)[number]>(PLAYER_COLORS.map((color) => [color.id, color]))

export function isPlayerColorId(value: unknown): value is PlayerColorId {
  return typeof value === 'string' && BY_ID.has(value)
}

/** The color for an id. No id, or one this client does not know, gives the default. */
export function playerColor(id: string | null | undefined) {
  return (id ? BY_ID.get(id) : undefined) ?? BY_ID.get(DEFAULT_PLAYER_COLOR)!
}

/**
 * Style that sets `--player-color` (and the text color on top of it) for a row. With no color
 * (a Party, a 1v1, an older server) it sets nothing, so the screens keep their normal look.
 */
export function colorStyle(id: string | null | undefined, pattern?: string | null, accent?: string | null): Record<string, string> {
  if (!id || !isPlayerColorId(id)) return {}
  const color = playerColor(id)
  const style: Record<string, string> = { '--player-color': color.hex, '--player-color-ink': color.ink }
  // A member's pattern: `--player-fill` is the whole background, marks included.
  if (pattern) style['--player-fill'] = patternFill(pattern, color.hex, accentHex(accent))
  // The same look at the size of a progress bar (smaller marks), always set when there is a color.
  style['--player-bar'] = pattern ? patternFill(pattern, color.hex, accentHex(accent), 0.5) : color.hex
  return style
}

/** The hex of a pattern's mark color (a highlight color, black or white). Black when unknown. */
export function accentHex(id: string | null | undefined): string {
  const extra = PATTERN_EXTRA_COLORS.find((c) => c.id === (id ?? DEFAULT_ACCENT))
  return extra ? extra.hex : playerColor(id).hex
}

/*
 * Each account's chosen color, saved in this browser only, keyed by user id (guests and
 * members alike) so two accounts on one computer don't share one.
 *
 * TODO(supabase): like the profile picture (see profilePicture.ts), a Member's color should be
 * loaded from their account at log-in and saved there in setPlayerColor, so it follows them to
 * another device. Until then a new device or browser starts with the default.
 */
const STORAGE_KEY = 'bigwalk.playerColors'

function read(): Record<string, PlayerColorId> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const saved = JSON.parse(raw) as Record<string, unknown>
    const valid: Record<string, PlayerColorId> = {}
    for (const [userId, id] of Object.entries(saved)) {
      if (isPlayerColorId(id)) valid[userId] = id
    }
    return valid
  } catch {
    // Storage unavailable or corrupt: everyone has the default.
    return {}
  }
}

let current = read()
const listeners = new Set<() => void>()

export function getPlayerColor(userId: string): PlayerColorId | null {
  return current[userId] ?? null
}

/** Sets (or, with null, clears) an account's color. Every screen showing it updates. */
export function setPlayerColor(userId: string, id: PlayerColorId | null) {
  const next = { ...current }
  if (id) next[userId] = id
  else delete next[userId]
  current = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    // Storage full or unavailable: the choice lasts until reload.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function usePlayerColor(userId: string): PlayerColorId | null {
  return useSyncExternalStore(subscribe, () => current[userId] ?? null)
}
