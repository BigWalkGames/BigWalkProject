import { useEffect, useRef } from 'react';
import { useAuth } from '../../hooks/auth/useAuth';
import { menuMoveSound } from '../audio/menuSounds';
import { playSound } from '../audio/sound';
import { useAccessibilitySettings } from '../accessibility/accessibilitySettings';
import { COLORBLIND_PALETTES } from '../accessibility/colorblindPalettes';
import {
  getCustomTheme,
  readabilityWarnings,
  resetCustomTheme,
  setCustomColor,
  setSwirlColor,
  startCustomFrom,
  SWIRL_FOLLOWS,
  type SwirlPart,
} from './customTheme';
import { CUSTOM_THEME, setCustomThemeColors, setTheme, useTheme } from './themeSettings';
import { DEFAULT_THEME, findTheme, THEMES, type ThemeColors } from './themes';
import { useMyCustomTheme } from './useMyCustomTheme';
import './ThemeEditor.css';

type ColorRow = { key: keyof ThemeColors; label: string; note?: string };
type SwirlRow = { part: SwirlPart; label: string; note?: string };

/** Every theme color, grouped and labeled so players know what each one changes. */
const GROUPS: { title: string; rows: ColorRow[] }[] = [
  {
    title: 'Screen',
    rows: [
      { key: 'screen', label: 'Page background' },
      { key: 'light', label: 'Light panels & rows', note: 'also the text on buttons' },
      { key: 'container', label: 'Gray panels', note: 'history, chat, leaderboards' },
      { key: 'outlineLight', label: 'Outlines', note: 'keycaps, cards' },
    ],
  },
  {
    title: 'Top bar & buttons',
    rows: [
      { key: 'frame', label: 'Top bar & buttons' },
      { key: 'shade', label: 'Button hover' },
      { key: 'depth', label: 'Button borders' },
    ],
  },
  {
    title: 'Text & accent',
    rows: [
      { key: 'ink', label: 'Text', note: 'and title bars' },
      { key: 'accent', label: 'Accent', note: 'selected, pressed, hover outline' },
    ],
  },
];

const SWIRL_ROWS: SwirlRow[] = [
  { part: 'swirlLight', label: 'Swirl light' },
  { part: 'swirlDark', label: 'Swirl dark' },
  { part: 'highlight', label: 'Highlights', note: 'bright pixels and stars' },
];

/** The preset squares for a color: that color as each theme has it, without repeats. */
function presetsFor(key: keyof ThemeColors): string[] {
  return [...new Set(THEMES.map((theme) => theme.colors[key]))];
}

/**
 * The color editor under Settings > Theme (opened with the ^ next to the theme name).
 * Editing while a preset is in use starts a Custom theme copied from it. Members only.
 */
export function ThemeEditor({ id }: { id: string }) {
  const { user, isGuest } = useAuth();
  const userId = user?.id ?? 'local';
  const active = useTheme();
  const custom = useMyCustomTheme();
  const { colorblind } = useAccessibilitySettings();

  const onCustom = active === CUSTOM_THEME && custom !== null;
  const preset = findTheme(active) ?? findTheme(DEFAULT_THEME)!;
  const colors = onCustom ? custom.colors : preset.colors;
  const swirl = onCustom ? custom.swirl : {};

  // The first edit on a preset starts a Custom theme from it. The new colors go
  // straight to the theme store, then Custom is picked, so the app never shows a
  // frame of the old colors.
  const edit = (change: () => void) => {
    if (!onCustom) startCustomFrom(userId, preset.id);
    change();
    setCustomThemeColors(getCustomTheme(userId)?.colors ?? null);
    setTheme(CUSTOM_THEME);
  };
  const pickColor = (key: keyof ThemeColors, color: string) =>
    edit(() => setCustomColor(userId, key, color, preset.id));
  const pickSwirl = (part: SwirlPart, color: string | null) =>
    edit(() => setSwirlColor(userId, part, color, preset.id));

  const feedback = colorblind === 'off' ? undefined : COLORBLIND_PALETTES[colorblind];
  const warnings = isGuest ? [] : readabilityWarnings(colors, feedback);
  const baseName = onCustom ? findTheme(custom.base)?.name : undefined;

  return (
    <div id={id} className="theme-editor">
      {isGuest && <p className="theme-editor__note">Create an account to customize colors.</p>}
      {!isGuest && !onCustom && (
        <p className="theme-editor__note">Changing a color starts a Custom theme based on {preset.name}.</p>
      )}

      {GROUPS.map(({ title, rows }) => (
        <fieldset key={title} className="theme-editor__group" disabled={isGuest}>
          <legend className="theme-editor__legend">{title}</legend>
          {rows.map(({ key, label, note }) => (
            <SwatchRow
              key={key}
              label={label}
              note={note}
              value={colors[key]}
              presets={presetsFor(key)}
              disabled={isGuest}
              onPick={(color) => color && pickColor(key, color)}
            />
          ))}
        </fieldset>
      ))}

      <fieldset className="theme-editor__group" disabled={isGuest}>
        <legend className="theme-editor__legend">Background swirl</legend>
        {SWIRL_ROWS.map(({ part, label, note }) => {
          const follows = colors[SWIRL_FOLLOWS[part]];
          return (
            <SwatchRow
              key={part}
              label={label}
              note={note}
              value={swirl[part] ?? null}
              follow={{ color: follows, label: 'Match theme' }}
              presets={presetsFor(SWIRL_FOLLOWS[part])}
              disabled={isGuest}
              onPick={(color) => pickSwirl(part, color)}
            />
          );
        })}
      </fieldset>

      {warnings.length > 0 && (
        <ul className="theme-editor__warnings" role="status">
          {warnings.map((warning) => (
            <li key={warning}>⚠ {warning}</li>
          ))}
        </ul>
      )}

      {onCustom && baseName && (
        <button
          type="button"
          className="settings-button"
          onClick={() => {
            playSound('menuSelect');
            resetCustomTheme(userId);
          }}
          {...menuMoveSound}
        >
          Reset to {baseName}
        </button>
      )}
    </div>
  );
}

/**
 * One labeled color: preset squares, then a Custom "+" that opens the browser's color
 * picker. `follow` adds a first square that means "no color of its own" (value null).
 */
function SwatchRow({
  label,
  note,
  value,
  presets,
  follow,
  disabled,
  onPick,
}: {
  label: string;
  note?: string;
  value: string | null;
  presets: string[];
  follow?: { color: string; label: string };
  disabled: boolean;
  onPick: (color: string | null) => void;
}) {
  const shown = value ?? follow?.color ?? '';
  const isCustom = value !== null && !presets.includes(value);
  const sound = disabled ? {} : menuMoveSound;

  return (
    <div className="theme-editor__row" role="group" aria-label={label}>
      <span className="theme-editor__label">
        {label}
        {note && <span className="theme-editor__label-note">{note}</span>}
      </span>
      <div className="theme-editor__swatches">
        {follow && (
          <button
            type="button"
            className="theme-editor__swatch theme-editor__swatch--follow"
            style={{ background: follow.color }}
            aria-label={`${label}: ${follow.label}`}
            title={follow.label}
            aria-pressed={value === null}
            onClick={() => {
              playSound('menuSelect');
              onPick(null);
            }}
            {...sound}
          />
        )}
        {presets.map((color) => (
          <button
            key={color}
            type="button"
            className="theme-editor__swatch"
            style={{ background: color }}
            aria-label={`${label}: ${color}`}
            title={color}
            aria-pressed={value === color}
            onClick={() => {
              playSound('menuSelect');
              onPick(color);
            }}
            {...sound}
          />
        ))}
        <CustomSwatch label={label} value={shown} selected={isCustom} disabled={disabled} onPick={onPick} />
      </div>
    </div>
  );
}

/**
 * The Custom "+" square. The color applies when the picker closes (its "change"
 * event), not on every drag, so the app isn't recolored dozens of times a second.
 */
function CustomSwatch({
  label,
  value,
  selected,
  disabled,
  onPick,
}: {
  label: string;
  value: string;
  selected: boolean;
  disabled: boolean;
  onPick: (color: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  });

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const onChange = () => {
      playSound('menuSelect');
      onPickRef.current(input.value);
    };
    input.addEventListener('change', onChange);
    return () => input.removeEventListener('change', onChange);
    // The input is remounted (key={value}) when the color changes, so attach again.
  }, [value]);

  return (
    <label
      className={`theme-editor__swatch theme-editor__swatch--custom${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`}
      style={selected ? { background: value } : undefined}
      title="Custom color"
      {...(disabled ? {} : menuMoveSound)}
    >
      {!selected && <span aria-hidden="true">+</span>}
      <input
        ref={inputRef}
        key={value}
        type="color"
        className="theme-editor__color-input"
        defaultValue={value || '#000000'}
        disabled={disabled}
        aria-label={`${label}: custom color${selected ? ` (${value}, selected)` : ''}`}
      />
    </label>
  );
}
