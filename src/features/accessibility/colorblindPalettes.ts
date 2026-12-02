import type { ColorblindType } from './accessibilitySettings';

/**
 * Colorblind Mode's colors (Settings > Accessibility). Only the colors that carry
 * meaning change (correct / missed), never the whole screen. Themes don't set these
 * tokens, so they work with every theme; colorblindPalettes.test.ts checks each one
 * against all themes:
 *   letters (correct, missed): 4.5:1 on the screen background and light panels
 *   progress blocks: 3:1 on the gray panels
 *   loss rows / error messages: light text on the missed color, 4.5:1
 *   win rows / notices: ink text on the light correct color, 4.5:1
 */
export type ColorblindPalette = {
  /** --color-positive-bright: correct letters, the accuracy line (strong). */
  correct: string;
  /** --color-positive: win rows, notices, "ready" (light, ink text on it). */
  correctLight: string;
  /** --color-negative: missed letters, loss rows, error messages (strong). */
  missed: string;
  /** --heat-positive / --heat-negative: heatmap ends, lighter so key letters stay readable. */
  heatCorrect: string;
  heatMissed: string;
};

export const COLORBLIND_PALETTES: Record<Exclude<ColorblindType, 'off'>, ColorblindPalette> = {
  // Red looks dark and muddy: blue / amber, never red.
  protanopia: { correct: '#174886', correctLight: '#9dbbd9', missed: '#634700', heatCorrect: '#3f7fc4', heatMissed: '#d9a400' },
  // Red and green look alike: blue / orange.
  deuteranopia: { correct: '#174886', correctLight: '#9dbbd9', missed: '#833700', heatCorrect: '#3f7fc4', heatMissed: '#e0872e' },
  // Blue and yellow look alike: teal / red.
  tritanopia: { correct: '#00564f', correctLight: '#8fc7c1', missed: '#921a2c', heatCorrect: '#1f9a8f', heatMissed: '#d8344f' },
};

/** CSS variable for each palette color. */
export const PALETTE_TOKENS: Record<keyof ColorblindPalette, string> = {
  correct: '--color-positive-bright',
  correctLight: '--color-positive',
  missed: '--color-negative',
  heatCorrect: '--heat-positive',
  heatMissed: '--heat-negative',
};

/** Puts a type's colors on the page root, or removes them (back to the design colors) for 'off'. */
export function applyColorblindPalette(type: ColorblindType, root: HTMLElement = document.documentElement) {
  const palette = type === 'off' ? null : COLORBLIND_PALETTES[type];
  for (const [key, token] of Object.entries(PALETTE_TOKENS) as [keyof ColorblindPalette, string][]) {
    if (palette) root.style.setProperty(token, palette[key]);
    else root.style.removeProperty(token);
  }
}
