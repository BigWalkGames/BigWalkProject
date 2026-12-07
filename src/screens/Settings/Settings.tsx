import { useEffect, useRef, useState } from 'react';
import { KeyCap } from '../../components/KeyCap/KeyCap';
import {
  ACTION_IDS,
  ACTIONS,
  GROUPS,
  keyLabel,
  resetKeybinds,
  setKeybind,
  useKeybinds,
  type ActionId,
  type KeybindProblem,
} from '../../features/keybinds/keybinds';
import { ScreenLayout } from '../../components/ScreenLayout/ScreenLayout';
import { TabNav, type Tab } from '../../components/TabNav/TabNav';
import {
  setTypingSettings,
  useTypingSettings,
  type CaretSpeed,
} from '../../features/typing/typingSettings';
import { EMOTE_LIBRARY, EMOTE_SLOTS, type EmoteId } from '../../features/versus/emotes';
import { resetEmoteSlots, setEmoteSlot, useEmoteSlots } from '../../features/versus/emoteSettings';
import {
  setAudioSettings,
  useAudioSettings,
  type AudioChannel,
} from '../../features/audio/audioSettings';
import { playSound } from '../../features/audio/sound';
import { FONTS } from '../../features/fonts/fonts';
import {
  setFontSettings,
  useFontSettings,
  type FontSettings,
} from '../../features/fonts/fontSettings';
import {
  setAccessibilitySettings,
  useAccessibilitySettings,
  useSystemPrefersReducedMotion,
  type ColorblindType,
} from '../../features/accessibility/accessibilitySettings';
import { THEMES, type ThemeColors } from '../../features/themes/themes';
import { CUSTOM_THEME, setCustomThemeColors, setTheme, useTheme } from '../../features/themes/themeSettings';
import { ensureCustomTheme } from '../../features/themes/customTheme';
import { useMyCustomTheme } from '../../features/themes/useMyCustomTheme';
import { ThemeEditor } from '../../features/themes/ThemeEditor';
import { useAuth } from '../../hooks/auth/useAuth';
import './Settings.css';

/** Colorblind Mode choices: which pair each type gets is in index.css. */
const COLORBLIND_OPTIONS: { value: ColorblindType; label: string; note: string }[] = [
  { value: 'off', label: 'Off', note: 'green / red for correct and missed keys' },
  { value: 'protanopia', label: 'Protanopia', note: 'red looks dark: blue / amber' },
  { value: 'deuteranopia', label: 'Deuteranopia', note: 'red and green look alike: blue / orange' },
  { value: 'tritanopia', label: 'Tritanopia', note: 'blue and yellow look alike: teal / red' },
];

const CARET_SPEEDS: { value: CaretSpeed; label: string }[] = [
  { value: 'off', label: 'Off (jump)' },
  { value: 'fast', label: 'Fast' },
  { value: 'medium', label: 'Medium' },
  { value: 'slow', label: 'Slow' },
];

const TABS: Tab[] = [
  { id: 'typing', label: 'Typing' },
  { id: 'audio', label: 'Audio' },
  { id: 'emotes', label: 'Emotes' },
  { id: 'controls', label: 'Controls' },
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'theme', label: 'Theme' },
];

const FONT_PICKERS: { key: keyof FontSettings; label: string }[] = [
  { key: 'menu', label: 'Menu Font' },
  { key: 'typing', label: 'Typing Font' },
];

const VOLUMES: { channel: AudioChannel; label: string; note?: string }[] = [
  { channel: 'master', label: 'Master' },
  { channel: 'sfx', label: 'SFX' },
  { channel: 'music', label: 'Music', note: 'No music yet' },
];

/** Fewest milliseconds between sample clicks while dragging a slider. */
const PREVIEW_GAP_MS = 90;

export default function Settings() {
  const [tab, setTab] = useState('typing');

  return (
    <ScreenLayout title="Settings">
      <div className="settings">
        <TabNav tabs={TABS} active={tab} onChange={setTab} label="Settings sections" />
        {tab === 'typing' && <TypingSettings />}
        {tab === 'audio' && <AudioSettings />}
        {tab === 'emotes' && <EmoteSettings />}
        {tab === 'controls' && <ControlsSettings />}
        {tab === 'gameplay' && <GameplaySettings />}
        {tab === 'accessibility' && <AccessibilitySettings />}
        {tab === 'theme' && <ThemeSettings />}
      </div>
    </ScreenLayout>
  );
}

function TypingSettings() {
  const { caretSpeed, smoothLines } = useTypingSettings();

  return (
    <section className="settings-section" aria-labelledby="settings-typing">
      <h2 id="settings-typing" className="settings-section__title">
        Typing
      </h2>

      <label className="settings-row">
        <span>Smooth cursor</span>
        <select
          value={caretSpeed}
          onChange={(event) => setTypingSettings({ caretSpeed: event.target.value as CaretSpeed })}>
          {CARET_SPEEDS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <label className="settings-row">
        <span>Smooth line scroll</span>
        <input
          type="checkbox"
          checked={smoothLines}
          onChange={(event) => setTypingSettings({ smoothLines: event.target.checked })}
        />
      </label>
    </section>
  );
}

/** Master, SFX and Music volume, 0-100, saved like the other settings. */
function AudioSettings() {
  const levels = useAudioSettings();
  const lastPreview = useRef(0);

  // While dragging Master or SFX, a sample click plays at the new level.
  const preview = (channel: AudioChannel) => {
    if (channel === 'music') return;
    const now = performance.now();
    if (now - lastPreview.current < PREVIEW_GAP_MS) return;
    lastPreview.current = now;
    playSound('key');
  };

  return (
    <section className="settings-section" aria-labelledby="settings-audio">
      <h2 id="settings-audio" className="settings-section__title">
        Audio
      </h2>

      {VOLUMES.map(({ channel, label, note }) => (
        <label key={channel} className="settings-row settings-row--slider">
          <span>
            {label}
            {note && <span className="settings-row__note"> ({note})</span>}
          </span>
          <span className="settings-slider">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={levels[channel]}
              style={{ '--fill': `${levels[channel]}%` } as React.CSSProperties}
              onChange={(event) => {
                setAudioSettings({ [channel]: Number(event.target.value) });
                preview(channel);
              }}
            />
            <output className="settings-slider__value">{levels[channel]}</output>
          </span>
        </label>
      ))}
    </section>
  );
}

/** What each arrow key sends as an emote during a match. */
function EmoteSettings() {
  const emoteSlots = useEmoteSlots();

  return (
    <section className="settings-section" aria-labelledby="settings-emotes">
      <h2 id="settings-emotes" className="settings-section__title">
        Match emotes
      </h2>
      <p className="settings-note">
        Pick what each arrow key says during a Quick Match or Custom Game.
      </p>

      {EMOTE_SLOTS.map(({ slot, arrow, name }) => (
        <label key={slot} className="settings-row">
          <span>
            {arrow} {name} arrow
          </span>
          <select
            value={emoteSlots[slot]}
            onChange={(event) => setEmoteSlot(slot, event.target.value as EmoteId)}>
            {EMOTE_LIBRARY.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ))}

      <button type="button" className="settings-button" onClick={resetEmoteSlots}>
        Reset emotes
      </button>
    </section>
  );
}

/** Keys that never start a rebind: wait for a real key instead. */
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn']);

/** How long the "can't use that key" pop-up stays up. */
const REJECT_MESSAGE_MS = 3000;

/** A pressed key's name for the pop-up: 'w' → 'W', ' ' → 'Space', 'Enter' stays 'Enter'. */
function pressedKeyName(key: string): string {
  if (key === ' ') return 'Space';
  return key.length === 1 ? key.toUpperCase() : keyLabel(key.toLowerCase());
}

function rejectMessage(key: string, problem: KeybindProblem): string {
  const name = pressedKeyName(key);
  if (problem.reason === 'taken') {
    return `${name} is already used for ${ACTIONS[problem.by].label}. Pick another key, or press Esc to cancel.`;
  }
  return `${name} can't be used here. Pick another key, or press Esc to cancel.`;
}

/** The menu shortcuts. Click a key, then press the new one (Esc cancels). */
function ControlsSettings() {
  const binds = useKeybinds();
  const [listening, setListening] = useState<ActionId | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // The pop-up closes on its own after a few seconds.
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), REJECT_MESSAGE_MS);
    return () => window.clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    if (!listening) return;
    function onKeyDown(event: KeyboardEvent) {
      if (MODIFIER_KEYS.has(event.key)) return;
      // Capture phase on window runs before every other shortcut listener (useHotkeys, TabNav,
      // Back on Esc), and stopping it here means none of them see this key.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (event.key === 'Escape') {
        playSound('menuBack');
        setMessage(null);
        setListening(null);
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const problem = setKeybind(listening!, event.key);
      if (problem) {
        playSound('menuBack');
        setMessage(rejectMessage(event.key, problem));
        return; // keep listening for another key
      }
      playSound('menuSelect');
      setMessage(null);
      setListening(null);
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listening]);

  const start = (id: ActionId) => {
    playSound('menuSelect');
    setMessage(null);
    setListening((current) => (current === id ? null : id));
  };

  return (
    <section className="settings-section" aria-labelledby="settings-controls">
      <h2 id="settings-controls" className="settings-section__title">
        Controls
      </h2>
      <p className="settings-note">
        Click a key, then press the new one. Esc cancels. Each key can only be used once per screen.
      </p>

      {GROUPS.map((group) => (
        <div key={group.id} className="settings-keybind-group">
          <h3 className="settings-keybind-group__title">{group.label}</h3>
          {ACTION_IDS.filter((id) => ACTIONS[id].group === group.id).map((id) => (
            <div key={id} className="settings-row">
              <span>{ACTIONS[id].label}</span>
              <button
                type="button"
                className={`settings-keybind${listening === id ? ' is-listening' : ''}`}
                aria-label={`${ACTIONS[id].label}: ${listening === id ? 'press a key' : keyLabel(binds[id])}. Change key`}
                aria-pressed={listening === id}
                onClick={() => start(id)}>
                <KeyCap label={listening === id ? '…' : keyLabel(binds[id])} size="sm" />
              </button>
            </div>
          ))}
        </div>
      ))}

      <button
        type="button"
        className="settings-button"
        onClick={() => {
          setListening(null);
          setMessage(null);
          resetKeybinds();
        }}>
        Reset controls
      </button>

      {/* role="alert" so screen readers announce it too. */}
      {message && (
        <div className="settings-toast" role="alert">
          {message}
        </div>
      )}
    </section>
  );
}

/** Fonts for menus and for the words being typed (list in features/fonts/fonts.ts). */
function GameplaySettings() {
  const fonts = useFontSettings();

  return (
    <section className="settings-section" aria-labelledby="settings-gameplay">
      <h2 id="settings-gameplay" className="settings-section__title">
        Gameplay
      </h2>

      {FONT_PICKERS.map(({ key, label }) => (
        <label key={key} className="settings-row">
          <span>{label}</span>
          <select
            value={fonts[key]}
            onChange={(event) => setFontSettings({ [key]: event.target.value })}>
            {FONTS.map(({ name }) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ))}
    </section>
  );
}

/** Colorblind Mode, Mistake marks and Motion Reduction (P45). */
function AccessibilitySettings() {
  const { colorblind, marks, reduceMotion } = useAccessibilitySettings();
  const colorblindNote = COLORBLIND_OPTIONS.find((option) => option.value === colorblind)?.note;
  const systemReducesMotion = useSystemPrefersReducedMotion();

  return (
    <section className="settings-section" aria-labelledby="settings-accessibility">
      <h2 id="settings-accessibility" className="settings-section__title">
        Accessibility
      </h2>

      <label className="settings-row">
        <span>
          Colorblind Mode
          {colorblindNote && <span className="settings-row__note"> ({colorblindNote})</span>}
        </span>
        <select
          value={colorblind}
          onChange={(event) =>
            setAccessibilitySettings({ colorblind: event.target.value as ColorblindType })
          }>
          {COLORBLIND_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <label className="settings-row">
        <span>
          Mistake marks
          <span className="settings-row__note">
            {' '}
            (underlines missed letters, stripes weak keys and missed words)
          </span>
        </span>
        <input
          type="checkbox"
          checked={marks}
          onChange={(event) => setAccessibilitySettings({ marks: event.target.checked })}
        />
      </label>

      <label className="settings-row">
        <span>
          Motion Reduction
          <span className="settings-row__note"> (turns off non-essential animations)</span>
        </span>
        <input
          type="checkbox"
          checked={reduceMotion}
          onChange={(event) => setAccessibilitySettings({ reduceMotion: event.target.checked })}
        />
      </label>

      {systemReducesMotion && !reduceMotion && (
        <p className="settings-note">
          Your device asks for reduced motion, so animations are already off.
        </p>
      )}
    </section>
  );
}

/** Color themes (features/themes/themes.ts): one row of 8, picked with a click or the arrow keys. */
function ThemeSettings() {
  const active = useTheme();
  const { user, isMember } = useAuth();
  const custom = useMyCustomTheme();
  const [editorOpen, setEditorOpen] = useState(false);
  const activePreset = THEMES.find((t) => t.id === active);
  const activeName =
    active === CUSTOM_THEME ? (isMember ? 'Custom' : 'Custom (members only)') : activePreset?.name;
  // The Custom tile previews the player's Custom colors, or the theme it would start from.
  const customPreview = custom?.colors ?? activePreset?.colors ?? THEMES[0].colors;

  const pickCustom = () => {
    if (!isMember || !user) return;
    const made = ensureCustomTheme(user.id, activePreset?.id ?? THEMES[0].id);
    setCustomThemeColors(made.colors); // before switching, so no frame shows the old colors
    setTheme(CUSTOM_THEME);
  };

  return (
    <section className="settings-section settings-section--wide" aria-labelledby="settings-theme">
      <h2 id="settings-theme" className="settings-section__title">
        Theme
      </h2>
      <p className="settings-note">Add more character to your experience.</p>

      <div className="theme-grid" role="radiogroup" aria-labelledby="settings-theme">
        {THEMES.map(({ id, name, colors }) => (
          <ThemeTile key={id} id={id} name={name} colors={colors} checked={active === id} onPick={() => setTheme(id)} />
        ))}
        <ThemeTile
          id={CUSTOM_THEME}
          name={isMember ? 'Custom' : 'Custom (create an account to use it)'}
          colors={customPreview}
          checked={active === CUSTOM_THEME}
          locked={!isMember}
          onPick={pickCustom}
        />
      </div>

      <p className="theme-current" aria-live="polite">
        {activeName}
        <button
          type="button"
          className={`theme-current__toggle${editorOpen ? ' is-open' : ''}`}
          aria-expanded={editorOpen}
          aria-controls="theme-editor"
          aria-label={editorOpen ? 'Hide color settings' : 'Customize colors'}
          title={editorOpen ? 'Hide color settings' : 'Customize colors'}
          onClick={() => {
            playSound('menuSelect');
            setEditorOpen((open) => !open);
          }}
        >
          ^
        </button>
      </p>

      {editorOpen && <ThemeEditor id="theme-editor" />}
    </section>
  );
}

/** One theme in the grid: a mini screen with the theme's background, bar, row and accent. */
function ThemeTile({
  id,
  name,
  colors,
  checked,
  locked = false,
  onPick,
}: {
  id: string;
  name: string;
  colors: ThemeColors;
  checked: boolean;
  locked?: boolean;
  onPick: () => void;
}) {
  return (
    <label className={`theme-tile${locked ? ' is-locked' : ''}`} title={name}>
      <input
        type="radio"
        name="theme"
        value={id}
        checked={checked}
        disabled={locked}
        onChange={onPick}
        aria-label={name}
      />
      <span
        className="theme-tile__preview"
        aria-hidden="true"
        style={
          {
            '--tile-screen': colors.screen,
            '--tile-frame': colors.frame,
            '--tile-light': colors.light,
            '--tile-accent': colors.accent,
          } as React.CSSProperties
        }>
        <span className="theme-tile__bar" />
        <span className="theme-tile__row" />
        <span className="theme-tile__dot" />
        {id === CUSTOM_THEME && <span className="theme-tile__custom">{locked ? '🔒' : '+'}</span>}
      </span>
    </label>
  );
}
