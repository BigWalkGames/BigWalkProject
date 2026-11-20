import { useEffect, useRef } from 'react'
import { useAuth } from '../../hooks/auth/useAuth'
import { menuMoveSound } from '../audio/menuSounds'
import { playSound } from '../audio/sound'
import {
  BACKGROUND_PARTS,
  BACKGROUND_PRESETS,
  resetBackgroundColors,
  setBackgroundColor,
  type BackgroundPartId,
} from './backgroundColors'
import { useMyBackgroundColors } from './useMyBackgroundColors'
import './KeySkinPicker.css'
import './BackgroundPicker.css'

/**
 * "Background" on the Account Customization tab, under Keyboard skins. One row
 * per part of the background; click a square (or Custom) to recolor that part.
 * The background behind the panel updates right away. Guests can't use it.
 */
export function BackgroundPicker() {
  const { user, isGuest } = useAuth()
  const userId = user?.id ?? 'local'
  const colors = useMyBackgroundColors()
  const changed = Object.keys(colors).length > 0

  return (
    <section className="skin-picker bg-picker" aria-labelledby="bg-picker-title">
      <h2 id="bg-picker-title" className="skin-picker__title">Background</h2>
      {isGuest && <p className="skin-picker__note">Create an account to customize the background.</p>}

      <div className="bg-picker__rows">
        {BACKGROUND_PARTS.map(({ id, label }) => (
          <PartRow
            key={id}
            part={id}
            label={label}
            value={colors[id] ?? BACKGROUND_PRESETS[id][0]}
            disabled={isGuest}
            onPick={(color) => setBackgroundColor(userId, id, color)}
          />
        ))}
      </div>

      <button
        type="button"
        className="bg-picker__reset"
        disabled={isGuest || !changed}
        onClick={() => {
          playSound('menuSelect')
          resetBackgroundColors(userId)
        }}
        {...menuMoveSound}
      >
        Reset background
      </button>
    </section>
  )
}

function PartRow({
  part,
  label,
  value,
  disabled,
  onPick,
}: {
  part: BackgroundPartId
  label: string
  value: string
  disabled: boolean
  onPick: (color: string) => void
}) {
  const presets = BACKGROUND_PRESETS[part]
  const isCustom = !presets.includes(value)

  return (
    <div className="bg-picker__row" role="group" aria-label={`${label} color`}>
      <span className="bg-picker__label">{label}</span>
      <div className="bg-picker__swatches">
        {presets.map((color, i) => (
          <button
            key={color}
            type="button"
            className="bg-picker__swatch"
            style={{ background: color }}
            aria-label={i === 0 ? `${label}: default` : `${label}: ${color}`}
            title={i === 0 ? 'Default' : color}
            aria-pressed={value === color}
            disabled={disabled}
            onClick={() => {
              playSound('menuSelect')
              onPick(color)
            }}
            {...(disabled ? {} : menuMoveSound)}
          />
        ))}
        <CustomSwatch label={label} value={value} selected={isCustom} disabled={disabled} onPick={onPick} />
      </div>
    </div>
  )
}

/**
 * The "Custom" square: opens the browser's color picker. The color is applied
 * when the picker is closed (its "change" event), not on every drag, so the
 * swirl isn't redrawn dozens of times while choosing.
 */
function CustomSwatch({
  label,
  value,
  selected,
  disabled,
  onPick,
}: {
  label: string
  value: string
  selected: boolean
  disabled: boolean
  onPick: (color: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const onPickRef = useRef(onPick)
  useEffect(() => {
    onPickRef.current = onPick
  })

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    const onChange = () => {
      playSound('menuSelect')
      onPickRef.current(input.value)
    }
    input.addEventListener('change', onChange)
    return () => input.removeEventListener('change', onChange)
    // The input is remounted (key={value}) when the color changes, so attach again.
  }, [value])

  return (
    <label
      className={`bg-picker__swatch bg-picker__swatch--custom${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`}
      style={selected ? { background: value } : undefined}
      title="Custom color"
      {...(disabled ? {} : menuMoveSound)}
    >
      {!selected && <span aria-hidden="true">+</span>}
      <input
        ref={inputRef}
        type="color"
        className="bg-picker__color-input"
        // Uncontrolled: it starts at the current color each time the row renders a new one.
        key={value}
        defaultValue={value}
        disabled={disabled}
        aria-label={`${label}: custom color${selected ? ` (${value}, selected)` : ''}`}
      />
    </label>
  )
}
