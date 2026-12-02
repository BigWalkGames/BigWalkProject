import { useHotkeys } from '../../hooks/useHotkeys';
import { playSound } from '../../features/audio/sound';
import { useKeysDown } from '../../hooks/useKeysDown';
import { KeyCap } from '../KeyCap/KeyCap';
import { keyLabel, useKeybinds } from '../../features/keybinds/keybinds';
import './TabNav.css';

export type Tab = { id: string; label: string };

type TabNavProps = {
  tabs: Tab[];
  active: string;
  onChange: (id: string) => void;
  label?: string; // accessible name for the tab bar
  hotkeysEnabled?: boolean; // turn Q / E off while a pop-up is open
};

/** Q / E keycaps flip between the tabs; the tabs are also clickable. */
export function TabNav({
  tabs,
  active,
  onChange,
  label = 'Sections',
  hotkeysEnabled = true,
}: TabNavProps) {
  const index = Math.max(
    0,
    tabs.findIndex((t) => t.id === active),
  );

  // Switching tabs plays the menu move click (not select).
  const select = (id: string) => {
    if (id === active) return;
    playSound('menuMove');
    onChange(id);
  };

  const go = (offset: number) => {
    const next = tabs[index + offset];
    if (next) select(next.id);
  };

  const binds = useKeybinds();
  const prevKey = binds['tabs.prev'];
  const nextKey = binds['tabs.next'];
  useHotkeys(
    { [prevKey]: () => go(-1), [nextKey]: () => go(1) },
    { enabled: hotkeysEnabled, sound: false },
  );
  const keysDown = useKeysDown([prevKey, nextKey]);

  return (
    <nav className="tab-nav" aria-label={label}>
      <span className="tab-nav__keys" aria-hidden="true">
        <KeyCap label={keyLabel(prevKey)} size="sm" pressed={keysDown.has(prevKey)} />
        <KeyCap label={keyLabel(nextKey)} size="sm" pressed={keysDown.has(nextKey)} />
      </span>

      <div className="tab-nav__tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === active}
            className={`tab-nav__tab${tab.id === active ? ' is-active' : ''}`}
            onClick={() => select(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
