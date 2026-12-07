import { useSyncExternalStore } from 'react';
import { contrast, CONTRAST_CHECKS, DEFAULT_THEME, findTheme, THEME_TOKENS, type ThemeColors } from './themes';

/**
 * The Custom theme (Settings > Theme), for Members: every theme color plus the three
 * background swirl colors, each set by hand. It starts as a copy of the theme the
 * player had picked (`base`), which Reset goes back to.
 *
 * Saved per account on this device, like keyboard skins.
 * TODO(server): save to the account once there's an RPC for it, so it follows a
 * Member to any device.
 */

/** The swirl's three bands (swirl.ts). Unset follows the theme's own colors. */
export type SwirlPart = 'swirlLight' | 'swirlDark' | 'highlight';
export type SwirlColors = Partial<Record<SwirlPart, string>>;

export type CustomTheme = {
  /** The preset it was made from; Reset copies its colors back. */
  base: string;
  colors: ThemeColors;
  swirl: SwirlColors;
};

export const SWIRL_PARTS: SwirlPart[] = ['swirlLight', 'swirlDark', 'highlight'];

/** The theme color each swirl band follows when it has no color of its own. */
export const SWIRL_FOLLOWS: Record<SwirlPart, keyof ThemeColors> = {
  swirlLight: 'light',
  swirlDark: 'outlineLight',
  highlight: 'accent',
};

const HEX = /^#[0-9a-f]{6}$/;

/** "#rrggbb" in lowercase, or undefined for anything else. */
export function cleanColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const color = value.trim().toLowerCase();
  return HEX.test(color) ? color : undefined;
}

function baseColors(id: string): ThemeColors {
  return { ...(findTheme(id) ?? findTheme(DEFAULT_THEME)!).colors };
}

/** A Custom theme copied from a preset, with the swirl following its colors. */
export function customFrom(baseId: string): CustomTheme {
  const base = findTheme(baseId) ? baseId : DEFAULT_THEME;
  return { base, colors: baseColors(base), swirl: {} };
}

/** Saved data over its base preset, keeping only valid colors. */
function cleanCustom(raw: unknown): CustomTheme | null {
  if (!raw || typeof raw !== 'object') return null;
  const saved = raw as Record<string, unknown>;
  const custom = customFrom(typeof saved.base === 'string' ? saved.base : DEFAULT_THEME);
  const colors = (saved.colors && typeof saved.colors === 'object' ? saved.colors : {}) as Record<string, unknown>;
  for (const key of Object.keys(THEME_TOKENS) as (keyof ThemeColors)[]) {
    custom.colors[key] = cleanColor(colors[key]) ?? custom.colors[key];
  }
  const swirl = (saved.swirl && typeof saved.swirl === 'object' ? saved.swirl : {}) as Record<string, unknown>;
  for (const part of SWIRL_PARTS) {
    const color = cleanColor(swirl[part]);
    if (color) custom.swirl[part] = color;
  }
  return custom;
}

export const CUSTOM_THEME_STORAGE_KEY = 'bigwalk.customThemes';
/** Where the old Account > Customization > Background colors were kept. */
const OLD_BACKGROUND_KEY = 'bigwalk.backgroundColors';

function readJson(key: string): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {}; // Storage unavailable or corrupt
  }
}

function read(): Record<string, CustomTheme> {
  const themes: Record<string, CustomTheme> = {};
  for (const [userId, raw] of Object.entries(readJson(CUSTOM_THEME_STORAGE_KEY))) {
    const custom = cleanCustom(raw);
    if (custom) themes[userId] = custom;
  }
  // Background colors picked before they moved here carry over into Custom.
  for (const [userId, raw] of Object.entries(readJson(OLD_BACKGROUND_KEY))) {
    if (themes[userId] || !raw || typeof raw !== 'object') continue;
    const old = raw as Record<string, unknown>;
    const custom = customFrom(DEFAULT_THEME);
    custom.colors.screen = cleanColor(old.base) ?? custom.colors.screen;
    for (const part of SWIRL_PARTS) {
      const color = cleanColor(old[part]);
      if (color) custom.swirl[part] = color;
    }
    themes[userId] = custom;
  }
  return themes;
}

let current = read();
const listeners = new Set<() => void>();

function store(next: Record<string, CustomTheme>) {
  current = next;
  try {
    localStorage.setItem(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage full or unavailable: the colors last until reload.
  }
  for (const listener of listeners) listener();
}

/** The account's Custom theme, or null if it hasn't made one. */
export function getCustomTheme(userId: string): CustomTheme | null {
  return current[userId] ?? null;
}

/**
 * Sets one theme color. With no Custom theme yet, one is made from `startFrom`
 * (the theme in use) first. An invalid color is ignored.
 */
export function setCustomColor(userId: string, key: keyof ThemeColors, color: string, startFrom: string) {
  const clean = cleanColor(color);
  if (!clean) return;
  const custom = current[userId] ?? customFrom(startFrom);
  store({ ...current, [userId]: { ...custom, colors: { ...custom.colors, [key]: clean } } });
}

/** Sets one swirl color, or `null` to follow the theme again. */
export function setSwirlColor(userId: string, part: SwirlPart, color: string | null, startFrom: string) {
  const clean = color === null ? null : cleanColor(color);
  if (clean === undefined) return;
  const custom = current[userId] ?? customFrom(startFrom);
  const swirl = { ...custom.swirl };
  if (clean) swirl[part] = clean;
  else delete swirl[part];
  store({ ...current, [userId]: { ...custom, swirl } });
}

/** Makes a Custom theme from `startFrom` if there isn't one yet (picking the Custom tile). */
export function ensureCustomTheme(userId: string, startFrom: string): CustomTheme {
  const existing = current[userId];
  if (existing) return existing;
  const custom = customFrom(startFrom);
  store({ ...current, [userId]: custom });
  return custom;
}

/**
 * Starts the Custom theme over as a copy of a preset. Used when the player edits a
 * color while a preset is in use: the edit starts a new Custom from what they see.
 */
export function startCustomFrom(userId: string, presetId: string) {
  store({ ...current, [userId]: customFrom(presetId) });
}

/** Back to the preset the Custom theme was made from. */
export function resetCustomTheme(userId: string) {
  const custom = current[userId];
  if (!custom) return;
  store({ ...current, [userId]: customFrom(custom.base) });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCustomTheme(userId: string): CustomTheme | null {
  return useSyncExternalStore(subscribe, () => getCustomTheme(userId));
}

/**
 * Readability problems in a set of colors, by the same rules the preset themes are
 * tested with (themes.ts), plus the correct / missed letter colors when given.
 */
export function readabilityWarnings(
  colors: ThemeColors,
  feedback?: { correct: string; missed: string },
): string[] {
  const warnings = CONTRAST_CHECKS.filter(({ fg, bg, min }) => contrast(colors[fg], colors[bg]) < min).map(
    ({ what }) => `Hard to read: ${what}`,
  );
  if (feedback) {
    for (const [name, color] of [['correct', feedback.correct], ['missed', feedback.missed]] as const) {
      if (contrast(color, colors.light) < 4.5 || contrast(color, colors.screen) < 4.5) {
        warnings.push(`Hard to read: ${name} letters (Colorblind Mode)`);
      }
    }
  }
  return warnings;
}
