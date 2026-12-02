import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeLocalStorage } from '../../tests/wordEngineFixtures';

const STORAGE_KEY = 'bigwalk.keybinds';
let storage: Map<string, string>;

// The store keeps state at module level, so each test loads a fresh copy.
async function load(saved?: unknown) {
  if (saved !== undefined) storage.set(STORAGE_KEY, JSON.stringify(saved));
  vi.resetModules();
  return import('./keybinds');
}

beforeEach(() => {
  storage = fakeLocalStorage();
});

describe('keybinds', () => {
  it('starts on the defaults', async () => {
    const k = await load();
    expect(k.getKeybinds()).toEqual(k.DEFAULT_KEYBINDS);
    expect(k.getKeybinds()['home.solo']).toBe('s');
  });

  it('rebinds, saves to this device, and reports the edit', async () => {
    const k = await load();
    const edits: unknown[] = [];
    k.onKeybindsEdited((binds) => edits.push(binds));

    expect(k.setKeybind('home.solo', 'X')).toBe(true);

    expect(k.getKeybinds()['home.solo']).toBe('x');
    expect(JSON.parse(storage.get(STORAGE_KEY)!)['home.solo']).toBe('x');
    expect(edits).toHaveLength(1);
  });

  it('refuses a key another action on the same screen uses, and says which', async () => {
    const k = await load();
    const edits: unknown[] = [];
    k.onKeybindsEdited((binds) => edits.push(binds));

    expect(k.setKeybind('home.solo', 'W')).toEqual({ reason: 'taken', by: 'home.multiplayer' });

    expect(k.getKeybinds()['home.solo']).toBe('s');
    expect(k.getKeybinds()['home.multiplayer']).toBe('w');
    expect(edits).toEqual([]);
  });

  it('accepts the key an action already has', async () => {
    const k = await load();
    expect(k.setKeybind('home.solo', 's')).toBeNull();
  });

  it('lets two screens use the same key', async () => {
    const k = await load();
    k.setKeybind('solo.timeAttack', 'c'); // C is Custom Game on Multiplayer

    expect(k.getKeybinds()['solo.timeAttack']).toBe('c');
    expect(k.getKeybinds()['multiplayer.custom']).toBe('c');
  });

  it('refuses reserved keys and keys a screen already uses', async () => {
    const k = await load();
    const invalid = { reason: 'invalid' };
    for (const key of ['Escape', 'Enter', 'Tab', ' ', 'Shift', 'F1']) {
      expect(k.setKeybind('home.solo', key)).toEqual(invalid);
    }
    expect(k.setKeybind('home.solo', 'f')).toEqual(invalid); // the F + J chord
    expect(k.setKeybind('solo.history', 'd')).toEqual(invalid); // the length dropdown
    expect(k.setKeybind('solo.history', '1')).toEqual(invalid); // a length key
    expect(k.setKeybind('custom.create', 'f')).toBeNull(); // F is free off Home
    expect(k.getKeybinds()['home.solo']).toBe('s');
  });

  it('accepts arrow keys and labels them', async () => {
    const k = await load();
    expect(k.setKeybind('tabs.prev', 'ArrowLeft')).toBe(true);
    expect(k.keyLabel(k.getKeybinds()['tabs.prev'])).toBe('←');
    expect(k.keyLabel('q')).toBe('Q');
  });

  it('reads saved binds, ignoring invalid ones', async () => {
    const k = await load({
      'home.solo': 'x',
      'home.account': 'escape',
      'not.an.action': 'z',
      'solo.history': 42,
    });
    expect(k.getKeybinds()['home.solo']).toBe('x');
    expect(k.getKeybinds()['home.account']).toBe('e');
    expect(k.getKeybinds()['solo.history']).toBe('h');
    expect(k.getKeybinds()).not.toHaveProperty('not.an.action');
  });

  it('resets a screen whose saved keys clash, leaving other screens alone', async () => {
    const k = await load({ 'home.solo': 'w', 'solo.timeAttack': 'z' });
    expect(k.getKeybinds()['home.solo']).toBe('s');
    expect(k.getKeybinds()['home.multiplayer']).toBe('w');
    expect(k.getKeybinds()['solo.timeAttack']).toBe('z');
  });

  it('survives corrupt storage', async () => {
    storage.set(STORAGE_KEY, '{not json');
    const k = await load();
    expect(k.getKeybinds()).toEqual(k.DEFAULT_KEYBINDS);
  });

  it('applies account binds and defaults without reporting edits', async () => {
    const k = await load();
    const edits: unknown[] = [];
    k.onKeybindsEdited((binds) => edits.push(binds));

    k.applyRemoteKeybinds({ 'home.solo': 'x' });
    expect(k.getKeybinds()['home.solo']).toBe('x');
    k.loadDefaultKeybinds();
    expect(k.getKeybinds()).toEqual(k.DEFAULT_KEYBINDS);
    expect(edits).toEqual([]);

    k.resetKeybinds(); // the player's own reset is an edit
    expect(edits).toHaveLength(1);
  });
});
