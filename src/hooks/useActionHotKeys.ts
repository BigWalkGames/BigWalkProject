import { useHotkeys } from './useHotkeys';
import { useKeybinds, type ActionId } from '../features/keybinds/keybinds';

type Options = Parameters<typeof useHotkeys>[1];

/**
 * useHotkeys, but by action name instead of by letter: the key for each action is
 * the player's own choice (Settings, Controls). Rebinding takes effect straight away.
 */
export function useActionHotkeys(
  actions: Partial<Record<ActionId, () => unknown>>,
  options?: Options,
) {
  const binds = useKeybinds();
  const map: Record<string, () => unknown> = {};
  for (const [id, action] of Object.entries(actions) as [ActionId, () => unknown][]) {
    map[binds[id]] = action;
  }
  useHotkeys(map, options);
}
