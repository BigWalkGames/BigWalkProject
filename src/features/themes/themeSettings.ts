import { useSyncExternalStore } from 'react';
import { DEFAULT_THEME, findTheme, THEME_TOKENS, type ThemeColors } from './themes';

/** The chosen theme id (from THEMES). Saved on this device, like fonts and audio. */
const STORAGE_KEY = 'bigwalk.theme';

function read(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (findTheme(saved)) return saved as string;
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
  if (!findTheme(id) || id === current) return;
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
  const theme = findTheme(current);
  for (const [key, token] of Object.entries(THEME_TOKENS) as [keyof ThemeColors, string][]) {
    if (!theme || theme.id === DEFAULT_THEME) root.style.removeProperty(token);
    else root.style.setProperty(token, theme.colors[key]);
  }
  root.dataset.theme = current;
}
