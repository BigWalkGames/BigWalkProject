import { useSyncExternalStore } from 'react'

/**
 * Background colors (Account > Customization > Background), for Members.
 *
 * Each part of the background can take its own color: the page color behind
 * everything and the three colors of the pixel swirl. Only the background uses
 * them; buttons, panels and text keep the design colors.
 *
 * Saved per account on this device, like keyboard skins (keySkins.ts).
 * TODO(server): save to the account once there is an RPC like
 * equip_keyboard_skin for background colors, so they follow a Member to any device.
 */

export const BACKGROUND_PARTS = [
  { id: 'base', label: 'Base', cssVar: '--bg-base', token: '--color-screen' },
  { id: 'swirlLight', label: 'Swirl light', cssVar: '--bg-swirl-light', token: '--color-light' },
  { id: 'swirlDark', label: 'Swirl dark', cssVar: '--bg-swirl-dark', token: '--color-outline-light' },
  { id: 'highlight', label: 'Highlights', cssVar: '--bg-highlight', token: '--color-accent' },
] as const

export type BackgroundPartId = (typeof BACKGROUND_PARTS)[number]['id']
export type BackgroundColors = Partial<Record<BackgroundPartId, string>>

/**
 * The preset squares for each part. The first is the default look. Base colors
 * stay light so the dark titles on the background are always readable.
 */
export const BACKGROUND_PRESETS: Record<BackgroundPartId, readonly string[]> = {
  base: ['#ede7da', '#f4efe6', '#e6eef0', '#e9f0e4', '#f2e6ea', '#ece6f2', '#e8e0c8', '#d9d2c5'],
  swirlLight: ['#e8dcc8', '#dfe9ec', '#dce8d6', '#efdce2', '#e2dcef', '#f0e2c4', '#e6d3bd', '#d6d0c4'],
  swirlDark: ['#c0a180', '#8fb3bf', '#93b38a', '#c993a5', '#a596c4', '#c9a24f', '#b5835a', '#9a9288'],
  highlight: ['#d98e36', '#3f8fbf', '#4f9a5a', '#c4566e', '#7d5fb0', '#e0b030', '#c75f0a', '#5a5a5a'],
}

const HEX = /^#[0-9a-f]{6}$/

/** A color the store accepts: "#rrggbb" (presets and the Custom picker both give this). */
export function cleanColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const color = value.trim().toLowerCase()
  return HEX.test(color) ? color : undefined
}

function cleanColors(raw: unknown): BackgroundColors {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const colors: BackgroundColors = {}
  for (const { id } of BACKGROUND_PARTS) {
    const color = cleanColor(saved[id])
    // The default color is stored as "nothing picked".
    if (color && color !== BACKGROUND_PRESETS[id][0]) colors[id] = color
  }
  return colors
}

export const BACKGROUND_STORAGE_KEY = 'bigwalk.backgroundColors'

function read(): Record<string, BackgroundColors> {
  try {
    const raw = localStorage.getItem(BACKGROUND_STORAGE_KEY)
    if (!raw) return {}
    const saved = JSON.parse(raw) as Record<string, unknown>
    const valid: Record<string, BackgroundColors> = {}
    for (const [userId, colors] of Object.entries(saved)) {
      const clean = cleanColors(colors)
      if (Object.keys(clean).length > 0) valid[userId] = clean
    }
    return valid
  } catch {
    return {} // Storage unavailable or corrupt: everyone has the default background.
  }
}

let current = read()
const listeners = new Set<() => void>()
const NONE: BackgroundColors = {}

function store(next: Record<string, BackgroundColors>) {
  current = next
  try {
    localStorage.setItem(BACKGROUND_STORAGE_KEY, JSON.stringify(current))
  } catch {
    // Storage full or unavailable: the colors last until reload.
  }
  for (const listener of listeners) listener()
}

export function getBackgroundColors(userId: string): BackgroundColors {
  return current[userId] ?? NONE
}

/** Sets one part's color for an account. An invalid color is ignored. */
export function setBackgroundColor(userId: string, part: BackgroundPartId, color: string) {
  const clean = cleanColor(color)
  if (!clean) return
  const colors = cleanColors({ ...getBackgroundColors(userId), [part]: clean })
  const next = { ...current }
  if (Object.keys(colors).length > 0) next[userId] = colors
  else delete next[userId]
  store(next)
}

/** Back to the default background for an account. */
export function resetBackgroundColors(userId: string) {
  if (!current[userId]) return
  const next = { ...current }
  delete next[userId]
  store(next)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useBackgroundColors(userId: string): BackgroundColors {
  return useSyncExternalStore(subscribe, () => getBackgroundColors(userId))
}
