import { useSyncExternalStore } from 'react';
import { DEFAULT_THEME, findTheme, THEME_TOKENS, type ThemeColors } from './themes';

/** The chosen theme id (from THEMES, or CUSTOM_THEME). Saved on this device, like fonts and audio. */
const STORAGE_KEY = 'bigwalk.theme';

/** The Members-only Custom theme (customTheme.ts); its colors come from setCustomThemeColors. */
export const CUSTOM_THEME = 'custom';

function isThemeId(id: unknown): id is string {
  return id === CUSTOM_THEME || Boolean(findTheme(id));
}

/**
 * The signed-in Member's Custom colors, set by CustomThemeApplier. Null for guests
 * and signed-out players, who see the default theme while Custom is picked.
 */
let customColors: ThemeColors | null = null;

function read(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isThemeId(saved)) return saved;
  } catch {
    // Storage unavailable: use the default.
  }
  return DEFAULT_THEME;
}

let current = read();
const listeners = new Set<() => void>();

export function getTheme(): string {
  return current;
}

/** Picks a theme (an unknown id is ignored), saves it and recolors the app at once. */
export function setTheme(id: string) {
  if (!isThemeId(id) || id === current) return;
  current = id;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Storage full or unavailable: the choice lasts until reload.
  }
  applyTheme();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme(): string {
  return useSyncExternalStore(subscribe, () => current);
}

/**
 * Points the color tokens at the chosen theme by setting them on <html>, which
 * wins over index.css's :root values. Classic removes them again, so index.css
 * applies unchanged. Call once at startup, before the first render.
 */
export function applyTheme() {
  const root = document.documentElement;
  const colors = current === CUSTOM_THEME ? customColors : findTheme(current)?.colors;
  const useDefault = !colors || current === DEFAULT_THEME;
  for (const [key, token] of Object.entries(THEME_TOKENS) as [keyof ThemeColors, string][]) {
    if (useDefault) root.style.removeProperty(token);
    else root.style.setProperty(token, colors[key]);
  }
  root.dataset.theme = current;
}

/**
 * The Custom theme's colors for the signed-in Member, or null (guest, signed out,
 * or no Custom theme yet). Recolors the app at once when Custom is the theme.
 */
export function setCustomThemeColors(colors: ThemeColors | null) {
  customColors = colors;
  if (current === CUSTOM_THEME) applyTheme();
}
