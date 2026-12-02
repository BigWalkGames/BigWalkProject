import { useSyncExternalStore } from 'react';

/**
 * Every menu shortcut the player can rebind (Settings, Controls).
 * `group` is the screen the key works on: a key only has to be unique within its group,
 * so Q can still mean Time Attack on Solo and Quick Match on Multiplayer.
 */
export const ACTIONS = {
  'home.solo': { label: 'Solo', group: 'home', default: 's' },
  'home.multiplayer': { label: 'Multiplayer', group: 'home', default: 'w' },
  'home.account': { label: 'Account', group: 'home', default: 'e' },
  'home.settings': { label: 'Settings', group: 'home', default: 'r' },

  'solo.timeAttack': { label: 'Time Attack', group: 'solo', default: 'q' },
  'solo.history': { label: 'History', group: 'solo', default: 'h' },

  'multiplayer.quickMatch': { label: 'Quick Match', group: 'multiplayer', default: 'q' },
  'multiplayer.custom': { label: 'Custom Game', group: 'multiplayer', default: 'c' },
  'multiplayer.party': { label: 'Party', group: 'multiplayer', default: 'p' },
  'multiplayer.matchHistory': { label: 'Match History', group: 'multiplayer', default: 'r' },
  'multiplayer.leaderboards': { label: 'Leaderboards', group: 'multiplayer', default: 'a' },

  'custom.create': { label: 'Create Room', group: 'custom', default: 'c' },
  'custom.join': { label: 'Join Room', group: 'custom', default: 'j' },

  'tabs.prev': { label: 'Previous tab', group: 'tabs', default: 'q' },
  'tabs.next': { label: 'Next tab', group: 'tabs', default: 'e' },
} as const;

export type ActionId = keyof typeof ACTIONS;
export type KeybindGroup = (typeof ACTIONS)[ActionId]['group'];
export type Keybinds = Record<ActionId, string>;

export const ACTION_IDS = Object.keys(ACTIONS) as ActionId[];

/** Section titles for Settings, in display order. */
export const GROUPS: { id: KeybindGroup; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'solo', label: 'Solo' },
  { id: 'multiplayer', label: 'Multiplayer' },
  { id: 'custom', label: 'Custom Game' },
  { id: 'tabs', label: 'Tabs' },
];

/** Never bindable: Esc stays Back so nobody can lock themselves out, Enter/Tab/Space keep forms and focus working. */
const RESERVED = new Set(['escape', 'enter', 'tab', ' ']);

/** Keys a screen already uses for something that isn't rebindable, so a bind can't take them there. */
const FIXED_IN_GROUP: Partial<Record<KeybindGroup, readonly string[]>> = {
  home: ['f', 'j'], // the F + J chord
  solo: ['1', '2', '3', 'd'], // Time Attack length keys and its dropdown
};

const NAMED_KEYS: Record<string, string> = {
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
};

/** Lower-cased, the same way useHotkeys reads event.key. */
export function normalizeKey(key: string): string {
  return key.toLowerCase();
}

/** Whether `key` may go on action `id`: a single character or an arrow key, not reserved there. */
export function canBind(id: ActionId, key: string): boolean {
  const k = normalizeKey(key);
  if (k.length !== 1 && !(k in NAMED_KEYS)) return false;
  if (RESERVED.has(k)) return false;
  return !FIXED_IN_GROUP[ACTIONS[id].group]?.includes(k);
}

/** Label for a keycap: 'q' → 'Q', 'arrowup' → '↑'. */
export function keyLabel(key: string): string {
  return NAMED_KEYS[key] ?? key.toUpperCase();
}

export const DEFAULT_KEYBINDS = Object.fromEntries(
  ACTION_IDS.map((id) => [id, ACTIONS[id].default]),
) as Keybinds;

/**
 * `raw` over `base`, keeping only valid keys. Saved data can be old, edited or from another device.
 * If that leaves two actions on one screen sharing a key, that screen goes back to its defaults.
 */
function clean(raw: unknown, base: Keybinds): Keybinds {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const next = { ...base };
  for (const id of ACTION_IDS) {
    const key = saved[id];
    if (typeof key === 'string' && canBind(id, key)) next[id] = normalizeKey(key);
  }
  for (const { id: group } of GROUPS) {
    const ids = ACTION_IDS.filter((id) => ACTIONS[id].group === group);
    const keys = ids.map((id) => next[id]);
    if (new Set(keys).size !== keys.length) {
      for (const id of ids) next[id] = DEFAULT_KEYBINDS[id];
    }
  }
  return next;
}

const STORAGE_KEY = 'bigwalk.keybinds';

function read(): Keybinds {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return clean(JSON.parse(raw), DEFAULT_KEYBINDS);
  } catch {
    // Storage unavailable or corrupt: use the defaults.
  }
  return DEFAULT_KEYBINDS;
}

let current = read();
const listeners = new Set<() => void>();
const editListeners = new Set<(binds: Keybinds) => void>();

function store(next: Keybinds) {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage full or unavailable: the binds last until reload.
  }
  for (const listener of listeners) listener();
}

/** A change made by the player. Saved here and reported to the account sync. */
function save(next: Keybinds) {
  store(next);
  for (const listener of editListeners) listener(current);
}

/** Why a key can't go on an action: not allowed there, or already used by another action on that screen. */
export type KeybindProblem = { reason: 'invalid' } | { reason: 'taken'; by: ActionId };

/** What would stop `key` going on action `id`, or null if it can. */
export function checkKeybind(id: ActionId, key: string): KeybindProblem | null {
  const k = normalizeKey(key);
  if (!canBind(id, k)) return { reason: 'invalid' };
  const by = ACTION_IDS.find(
    (other) => other !== id && ACTIONS[other].group === ACTIONS[id].group && current[other] === k,
  );
  return by ? { reason: 'taken', by } : null;
}

/**
 * Put `key` on one action. Returns null on success. A key that isn't allowed, or that another
 * action on the same screen already uses, changes nothing and returns the problem instead.
 */
export function setKeybind(id: ActionId, key: string): KeybindProblem | null {
  const problem = checkKeybind(id, key);
  if (problem) return problem;
  const k = normalizeKey(key);
  if (current[id] !== k) save({ ...current, [id]: k });
  return null;
}

export function resetKeybinds() {
  save(DEFAULT_KEYBINDS);
}

/** Binds loaded from the player's account. Not reported as an edit, so they aren't saved straight back. */
export function applyRemoteKeybinds(raw: unknown) {
  store(clean(raw, current));
}

/** Back to the defaults, e.g. for a new guest. Not reported as an edit (unlike resetKeybinds). */
export function loadDefaultKeybinds() {
  store(DEFAULT_KEYBINDS);
}

export function onKeybindsEdited(listener: (binds: Keybinds) => void) {
  editListeners.add(listener);
  return () => {
    editListeners.delete(listener);
  };
}

export function getKeybinds(): Keybinds {
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useKeybinds(): Keybinds {
  return useSyncExternalStore(subscribe, () => current);
}
