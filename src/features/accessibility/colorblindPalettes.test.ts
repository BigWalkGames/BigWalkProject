import { describe, expect, it } from 'vitest'
import { contrast, THEMES } from '../themes/themes'
import { COLORBLIND_TYPES } from './accessibilitySettings'
import { COLORBLIND_PALETTES, applyColorblindPalette, PALETTE_TOKENS } from './colorblindPalettes'

/**
 * Colorblind Mode's colors against every theme, so a new theme or color can't make
 * the correct / missed feedback hard to see (WCAG 2.1 AA, like themes.test.ts).
 */
describe.each(Object.entries(COLORBLIND_PALETTES))('Colorblind Mode: %s', (_, palette) => {
  it.each(THEMES.map((theme) => [theme.name, theme.colors] as const))('passes on the %s theme', (_, theme) => {
    for (const [name, color] of [['correct', palette.correct], ['missed', palette.missed]] as const) {
      expect(contrast(color, theme.screen), `${name} letters on the screen`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(color, theme.light), `${name} letters on light panels`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(color, theme.container), `${name} blocks on gray panels`).toBeGreaterThanOrEqual(3)
    }
    expect(contrast(theme.light, palette.missed), 'light text on the missed color').toBeGreaterThanOrEqual(4.5)
    expect(contrast(theme.ink, palette.correctLight), 'ink text on the light correct color').toBeGreaterThanOrEqual(4.5)
  })
})

describe('applyColorblindPalette', () => {
  function fakeRoot() {
    const props = new Map<string, string>()
    const style = {
      setProperty: (name: string, value: string) => void props.set(name, value),
      removeProperty: (name: string) => void props.delete(name),
    }
    return { props, root: { style } as unknown as HTMLElement }
  }

  it('has a palette for every type except off', () => {
    expect(Object.keys(COLORBLIND_PALETTES).sort()).toEqual(COLORBLIND_TYPES.filter((t) => t !== 'off').sort())
  })

  it('sets every token for a type, and removes them all for off', () => {
    const { props, root } = fakeRoot()
    applyColorblindPalette('tritanopia', root)
    expect(props.get('--color-negative')).toBe(COLORBLIND_PALETTES.tritanopia.missed)
    expect(props.size).toBe(Object.keys(PALETTE_TOKENS).length)
    applyColorblindPalette('off', root)
    expect(props.size).toBe(0)
  })
})
