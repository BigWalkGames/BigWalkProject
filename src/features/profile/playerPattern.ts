import { useSyncExternalStore } from 'react'

/**
 * A member's pattern: marks drawn over their color, like black dots on a pink bar. Only players
 * with an account can use one (the server ignores a guest's), and everyone in the room sees it.
 *
 * Keep the ids in step with PLAYER_PATTERN_IDS and PLAYER_ACCENT_IDS on the server
 * (src/playerProfiles.ts).
 */
export const PLAYER_PATTERNS = [
  { id: 'dots', label: 'Polka dots' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'diagonal', label: 'Diagonal stripes' },
  { id: 'checks', label: 'Checkers' },
] as const

export type PlayerPatternId = (typeof PLAYER_PATTERNS)[number]['id']

/** The color of a pattern's marks: any highlight color, or black or white. */
export const PATTERN_EXTRA_COLORS = [
  { id: 'black', label: 'Black', hex: '#1c1410' },
  { id: 'white', label: 'White', hex: '#ffffff' },
] as const

export const DEFAULT_ACCENT = 'black'

const PATTERN_IDS = new Set<string>(PLAYER_PATTERNS.map((pattern) => pattern.id))

export function isPlayerPatternId(value: unknown): value is PlayerPatternId {
  return typeof value === 'string' && PATTERN_IDS.has(value)
}

/**
 * The CSS background for a color with a pattern over it. `main` and `mark` are hex colors.
 * With no (or an unknown) pattern it is just the color.
 */
export function patternFill(pattern: string | null | undefined, main: string, mark: string, scale = 1): string {
  const px = (n: number) => `${Math.max(2, Math.round(n * scale))}px`
  switch (pattern) {
    case 'dots':
      return `radial-gradient(circle, ${mark} 0 32%, transparent 36%) 0 0 / ${px(18)} ${px(18)}, ${main}`
    case 'stripes':
      return `repeating-linear-gradient(90deg, ${main} 0 ${px(9)}, ${mark} ${px(9)} ${px(18)})`
    case 'diagonal':
      return `repeating-linear-gradient(45deg, ${main} 0 ${px(9)}, ${mark} ${px(9)} ${px(18)})`
    case 'checks':
      return `conic-gradient(${mark} 25%, ${main} 0 50%, ${mark} 0 75%, ${main} 0) 0 0 / ${px(24)} ${px(24)}`
    default:
      return main
  }
}

/*
 * Each account's chosen pattern and mark color, saved in this browser only (like the picture
 * and the color), keyed by user id.
 *
 * TODO(supabase): a Member's look belongs on their account, so it follows them to another
 * device: load it at log-in and save it in setPlayerPattern. Until then a new device or browser
 * starts plain.
 */
type Saved = { pattern: PlayerPatternId | null; accent: string | null }

const STORAGE_KEY = 'bigwalk.playerPatterns'
const NONE: Saved = { pattern: null, accent: null }

function read(): Record<string, Saved> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const saved = JSON.parse(raw) as Record<string, { pattern?: unknown; accent?: unknown }>
    const valid: Record<string, Saved> = {}
    for (const [userId, look] of Object.entries(saved)) {
      valid[userId] = {
        pattern: isPlayerPatternId(look?.pattern) ? look.pattern : null,
        accent: typeof look?.accent === 'string' ? look.accent : null,
      }
    }
    return valid
  } catch {
    return {}
  }
}

let current = read()
const listeners = new Set<() => void>()

export function getPlayerPattern(userId: string): Saved {
  return current[userId] ?? NONE
}

/** Sets an account's pattern and/or the color of its marks. Pass null to clear a field. */
export function setPlayerPattern(userId: string, change: Partial<Saved>) {
  current = { ...current, [userId]: { ...getPlayerPattern(userId), ...change } }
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

export function usePlayerPattern(userId: string): Saved {
  return useSyncExternalStore(subscribe, () => getPlayerPattern(userId))
}
