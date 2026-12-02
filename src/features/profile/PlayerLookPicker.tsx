import { useState } from 'react'
import { useAuth } from '../../hooks/auth/useAuth'
import { menuMoveSound } from '../audio/menuSounds'
import { playSound } from '../audio/sound'
import { accentHex, colorStyle, PLAYER_COLORS } from './playerColor'
import { PATTERN_EXTRA_COLORS, PLAYER_PATTERNS, patternFill, setPlayerPattern, usePlayerPattern } from './playerPattern'
import { useMyPlayerColor } from './useMyPlayerColor'
import './ProfilePicturePicker.css'
import './PlayerColorPicker.css'

const MARK_COLORS = [
  ...PLAYER_COLORS.map(({ id, label, hex }) => ({ id: id as string, label, hex: hex as string })),
  ...PATTERN_EXTRA_COLORS.map(({ id, label, hex }) => ({ id: id as string, label, hex: hex as string })),
]

/**
 * "Customize your look" on the Account page: a pattern over your color (polka dots, stripes...)
 * and the color of its marks. Members only. A guest sees everything here but it is locked, and
 * trying one says why. Everyone in your Custom Game sees a member's pattern.
 */
export function PlayerLookPicker() {
  const { user, isMember } = useAuth()
  const color = useMyPlayerColor() ?? 'orange'
  const saved = usePlayerPattern(user?.id ?? 'local')
  const [note, setNote] = useState('')
  const base = PLAYER_COLORS.find((c) => c.id === color)!.hex
  const marks = accentHex(saved.accent)
  const style = colorStyle(color)

  const locked = !isMember
  const choose = (change: { pattern?: (typeof PLAYER_PATTERNS)[number]['id'] | null; accent?: string | null }) => {
    if (locked) {
      playSound('menuBack')
      setNote('Patterns are for members. Create an account to unlock them.')
      return
    }
    playSound('menuSelect')
    setNote('')
    setPlayerPattern(user?.id ?? 'local', change)
  }

  return (
    <section className={`pfp-picker look-picker${locked ? ' is-locked' : ''}`} aria-labelledby="look-picker-title" style={style}>
      <h2 id="look-picker-title" className="pfp-picker__title">
        Customize your look{locked && <span className="look-picker__badge">Members only</span>}
      </h2>
      <div className="look-picker__body">
        <div className="look-picker__preview" style={{ background: patternFill(saved.pattern, base, marks) }} aria-hidden="true" />

        <div className="look-picker__group" role="group" aria-label="Pattern">
          <span className="look-picker__label">Pattern</span>
          <div className="look-picker__row">
            {[{ id: null, label: 'Plain' }, ...PLAYER_PATTERNS].map(({ id, label }) => (
              <button
                key={label}
                type="button"
                className="look-picker__tile"
                style={{ background: patternFill(id, base, marks) }}
                aria-pressed={!locked && (saved.pattern ?? null) === id}
                aria-disabled={locked}
                aria-label={label}
                title={locked ? `${label} (members only)` : label}
                onClick={() => choose({ pattern: id })}
                {...menuMoveSound}
              />
            ))}
          </div>
        </div>

        <div className="look-picker__group" role="group" aria-label="Pattern color">
          <span className="look-picker__label">Pattern color</span>
          <div className="look-picker__row color-picker">
            {MARK_COLORS.map(({ id, label, hex }) => (
              <button
                key={id}
                type="button"
                className="color-picker__swatch"
                style={{ background: hex }}
                aria-pressed={!locked && (saved.accent ?? 'black') === id}
                aria-disabled={locked}
                aria-label={label}
                title={locked ? `${label} (members only)` : label}
                onClick={() => choose({ accent: id })}
                {...menuMoveSound}
              />
            ))}
          </div>
        </div>

        <p className="look-picker__note" role="status">
          {note || (locked ? 'Create an account to unlock patterns. Guests can still pick a plain color above.' : 'Others in your Custom Games will see your pattern.')}
        </p>
      </div>
    </section>
  )
}
