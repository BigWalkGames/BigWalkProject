import { describe, expect, it } from 'vitest';
import { CONTRAST_CHECKS, contrast, DEFAULT_THEME, findTheme, THEMES } from './themes';
import rootCss from '../../index.css?raw';

describe('themes', () => {
  it('has 8 themes (one row) with unique ids', () => {
    expect(THEMES).toHaveLength(8);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(8);
  });

  it('starts with Classic, the default', () => {
    expect(THEMES[0].id).toBe(DEFAULT_THEME);
    expect(findTheme(DEFAULT_THEME)?.name).toBe('Classic');
  });

  it('uses "#rrggbb" colors only', () => {
    for (const theme of THEMES) {
      for (const value of Object.values(theme.colors)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('contrast', () => {
  it('matches known WCAG ratios', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

describe.each(THEMES)('$name meets WCAG 2.1 AA', (theme) => {
  it.each(CONTRAST_CHECKS)('$what ($fg on $bg) is at least $min:1', ({ fg, bg, min }) => {
    const ratio = contrast(theme.colors[fg], theme.colors[bg]);
    expect(ratio, `${theme.name}: ${fg} ${theme.colors[fg]} on ${bg} ${theme.colors[bg]} is ${ratio.toFixed(2)}:1`)
      .toBeGreaterThanOrEqual(min);
  });
});

// --color-corrected (letters missed, then fixed, on the results screen) isn't themed,
// so it has to stay readable on every theme's backgrounds.
describe('corrected letter color', () => {
  const corrected = rootCss.match(/--color-corrected:\s*(#[0-9a-f]{6})/)?.[1];

  it('is set in index.css', () => {
    expect(corrected).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each(THEMES.map((theme) => [theme.name, theme.colors] as const))('is readable on the %s theme', (_, colors) => {
    expect(contrast(corrected!, colors.screen), 'on the screen').toBeGreaterThanOrEqual(4.5);
    expect(contrast(corrected!, colors.light), 'on light panels').toBeGreaterThanOrEqual(4.5);
  });
});
