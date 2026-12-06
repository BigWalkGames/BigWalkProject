import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeLocalStorage } from '../../tests/wordEngineFixtures';
import { findTheme } from './themes';

// The store reads localStorage when it loads, so each test gets a fresh copy.
async function freshStore() {
  vi.resetModules();
  return import('./customTheme');
}

const OCEAN = findTheme('ocean')!.colors;
const CLASSIC = findTheme('classic')!.colors;

describe('Custom theme', () => {
  let storage: Map<string, string>;

  beforeEach(() => {
    vi.unstubAllGlobals();
    storage = fakeLocalStorage();
  });

  it('starts as a copy of the theme in use, with the swirl following it', async () => {
    const store = await freshStore();
    expect(store.getCustomTheme('m1')).toBeNull();
    const custom = store.ensureCustomTheme('m1', 'ocean');
    expect(custom).toEqual({ base: 'ocean', colors: OCEAN, swirl: {} });
    // A second call keeps the existing one.
    expect(store.ensureCustomTheme('m1', 'forest').base).toBe('ocean');
  });

  it('sets theme and swirl colors, ignoring bad ones', async () => {
    const store = await freshStore();
    store.setCustomColor('m1', 'frame', '#ABCDEF', 'ocean');
    store.setCustomColor('m1', 'accent', 'red', 'ocean');
    store.setSwirlColor('m1', 'highlight', '#112233', 'ocean');
    const custom = store.getCustomTheme('m1')!;
    expect(custom.colors.frame).toBe('#abcdef');
    expect(custom.colors.accent).toBe(OCEAN.accent);
    expect(custom.swirl).toEqual({ highlight: '#112233' });
    store.setSwirlColor('m1', 'highlight', null, 'ocean');
    expect(store.getCustomTheme('m1')!.swirl).toEqual({});
  });

  it('starting over from a preset replaces it, and Reset goes back to its base', async () => {
    const store = await freshStore();
    store.setCustomColor('m1', 'frame', '#abcdef', 'ocean');
    store.startCustomFrom('m1', 'classic');
    expect(store.getCustomTheme('m1')).toEqual({ base: 'classic', colors: CLASSIC, swirl: {} });
    store.setCustomColor('m1', 'ink', '#000000', 'classic');
    store.resetCustomTheme('m1');
    expect(store.getCustomTheme('m1')!.colors).toEqual(CLASSIC);
  });

  it('keeps each account separate and survives a reload', async () => {
    const store = await freshStore();
    store.setCustomColor('m1', 'screen', '#eeeeee', 'ocean');
    store.setCustomColor('m2', 'screen', '#dddddd', 'forest');
    const reloaded = await freshStore();
    expect(reloaded.getCustomTheme('m1')!.colors.screen).toBe('#eeeeee');
    expect(reloaded.getCustomTheme('m2')!.base).toBe('forest');
  });

  it('drops bad saved data and fills missing colors from the base', async () => {
    const { CUSTOM_THEME_STORAGE_KEY } = await freshStore();
    storage.set(
      CUSTOM_THEME_STORAGE_KEY,
      JSON.stringify({ m1: { base: 'nope', colors: { ink: '#123456', frame: 'blue' }, swirl: { swirlDark: 7 } }, m2: 'junk' }),
    );
    const store = await freshStore();
    expect(store.getCustomTheme('m1')).toEqual({ base: 'classic', colors: { ...CLASSIC, ink: '#123456' }, swirl: {} });
    expect(store.getCustomTheme('m2')).toBeNull();
  });

  it('carries the old Account background colors over', async () => {
    storage.set('bigwalk.backgroundColors', JSON.stringify({ m1: { base: '#e6eef0', swirlDark: '#8fb3bf' } }));
    const store = await freshStore();
    const custom = store.getCustomTheme('m1')!;
    expect(custom.colors.screen).toBe('#e6eef0');
    expect(custom.swirl).toEqual({ swirlDark: '#8fb3bf' });
  });

  it('warns about hard-to-read colors, and not about the presets', async () => {
    const { readabilityWarnings } = await freshStore();
    expect(readabilityWarnings(CLASSIC)).toEqual([]);
    const unreadable = { ...CLASSIC, ink: CLASSIC.screen };
    expect(readabilityWarnings(unreadable).join(' ')).toContain('text on the screen background');
    const feedback = { correct: CLASSIC.light, missed: '#000000' };
    expect(readabilityWarnings(CLASSIC, feedback)).toEqual(['Hard to read: correct letters (Colorblind Mode)']);
  });
});
