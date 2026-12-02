/**
 * Color themes for Settings > Theme. Each theme sets the structural color
 * tokens from index.css; everything that reads them (backgrounds, containers,
 * buttons, the swirl) follows. Classic is index.css's own values.
 *
 * Kept the same in every theme on purpose: the leaderboard place colors, the
 * correct / wrong key colors (and Colorblind Mode's), and the shadows.
 *
 * Every theme keeps the light-surfaces / dark-frames pattern the tokens assume:
 * ink text on screen / light / container / accent, light text on frame / shade.
 * themes.test.ts checks each one against WCAG 2.1 AA.
 */
export type ThemeColors = {
  screen: string;        // --color-screen: screen background
  light: string;         // --color-light: light containers, table rows, text on dark
  outlineLight: string;  // --color-outline-light: keycap / card outlines
  container: string;     // --color-container: gray panels (history, leaderboards, chat)
  ink: string;           // --color-ink: text on light backgrounds, title bars
  frame: string;         // --color-frame: buttons, header, UI frame
  shade: string;         // --color-shade: button hover
  depth: string;         // --color-depth: button outlines
  accent: string;        // --color-accent: selected / pressed, hover outline
};

export type Theme = { id: string; name: string; colors: ThemeColors };

/** CSS variable for each color. */
export const THEME_TOKENS: Record<keyof ThemeColors, string> = {
  screen: '--color-screen',
  light: '--color-light',
  outlineLight: '--color-outline-light',
  container: '--color-container',
  ink: '--color-ink',
  frame: '--color-frame',
  shade: '--color-shade',
  depth: '--color-depth',
  accent: '--color-accent',
};

export const DEFAULT_THEME = 'classic';

export const THEMES: Theme[] = [
  { id: 'classic', name: 'Classic', colors: {
    screen: '#ede7da', light: '#e8dcc8', outlineLight: '#c0a180', container: '#a6a09b',
    ink: '#1c1410', frame: '#3a2c22', shade: '#4a3a2c', depth: '#55432f', accent: '#d98e36' } },
  { id: 'ocean', name: 'Ocean', colors: {
    screen: '#e3eef3', light: '#d6e7ef', outlineLight: '#8fb3c4', container: '#9fb4bf',
    ink: '#0d1b24', frame: '#1f3a4d', shade: '#2b4d63', depth: '#355b73', accent: '#4fb3d9' } },
  { id: 'forest', name: 'Forest', colors: {
    screen: '#e5ecdf', light: '#dbe6d2', outlineLight: '#9fb38b', container: '#a3ad9a',
    ink: '#121a0e', frame: '#26391f', shade: '#33492a', depth: '#3e5733', accent: '#8fc45a' } },
  { id: 'sakura', name: 'Sakura', colors: {
    screen: '#f6e9ec', light: '#f2dde3', outlineLight: '#d3a1b0', container: '#b9a3aa',
    ink: '#24121a', frame: '#5a2e40', shade: '#6d3a50', depth: '#7a4459', accent: '#f08fb0' } },
  { id: 'lavender', name: 'Lavender', colors: {
    screen: '#ece8f4', light: '#e2dcef', outlineLight: '#aea0cc', container: '#a9a3b8',
    ink: '#17122a', frame: '#3a2f5c', shade: '#4a3d70', depth: '#55477d', accent: '#b59cf0' } },
  { id: 'midnight', name: 'Midnight Blue', colors: {
    screen: '#dfe3ee', light: '#d3d9e8', outlineLight: '#8d9abd', container: '#9aa2b8',
    ink: '#0c1020', frame: '#141c3a', shade: '#1f2a52', depth: '#2a3660', accent: '#e0b84a' } },

  { id: 'sunset', name: 'Sunset', colors: {
    screen: '#f6e6da', light: '#f3dccb', outlineLight: '#d9a17e', container: '#b9a191',
    ink: '#22120a', frame: '#5c2a1a', shade: '#723524', depth: '#7f3d2b', accent: '#f59a4a' } },
  { id: 'teal', name: 'Teal', colors: {
    screen: '#e0f0ef', light: '#d2e9e7', outlineLight: '#86bdb8', container: '#98b3b0',
    ink: '#0a1c1b', frame: '#164744', shade: '#1f5a56', depth: '#276662', accent: '#7fd8cc' } },
];

export function findTheme(id: unknown): Theme | undefined {
  return THEMES.find((t) => t.id === id);
}

/* ---------- WCAG 2.1 contrast ---------- */

/** Relative luminance of a "#rrggbb" color (WCAG 2.1). */
export function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Contrast ratio between two "#rrggbb" colors, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The pairs each theme must pass: text needs 4.5:1 (AA, normal text), the
 * accent outline on a button needs 3:1 (AA, non-text UI).
 */
export const CONTRAST_CHECKS: { fg: keyof ThemeColors; bg: keyof ThemeColors; min: number; what: string }[] = [
  { fg: 'ink', bg: 'screen', min: 4.5, what: 'text on the screen background' },
  { fg: 'ink', bg: 'light', min: 4.5, what: 'text on light containers and rows' },
  { fg: 'ink', bg: 'container', min: 4.5, what: 'text on gray panels' },
  { fg: 'light', bg: 'frame', min: 4.5, what: 'button text' },
  { fg: 'light', bg: 'shade', min: 4.5, what: 'button text on hover' },
  { fg: 'ink', bg: 'accent', min: 4.5, what: 'pressed / selected button text' },
  { fg: 'accent', bg: 'frame', min: 3, what: 'hover / selected outline on a button' },
];
