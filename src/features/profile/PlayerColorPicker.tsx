import { useAuth } from '../../hooks/auth/useAuth'
import { menuMoveSound } from '../audio/menuSounds'
import { playSound } from '../audio/sound'
import { sendLook } from '../../net/quickMatch'
import { useQuickMatch } from '../../net/useQuickMatch'
import { PLAYER_COLORS, setPlayerColor } from './playerColor'
import { usePlayerPattern } from './playerPattern'
import { useMyPlayerColor } from './useMyPlayerColor'
import './ProfilePicturePicker.css'
import './PlayerColorPicker.css'

/**
 * Pick your highlight color. Used on the Account page and in the lobby. It updates every
 * screen showing your color right away, and tells the room you are in (if any) so the others
 * see it too. Guests can pick one as well.
 */
export function PlayerColorPicker({ compact = false }: { compact?: boolean }) {
  const { user, isMember } = useAuth()
  const look = usePlayerPattern(user?.id ?? 'local')
  const { lobby, sessionId, playerColors } = useQuickMatch()
  const mine = lobby?.players.find((player) => player.id === sessionId)
  // In a room the server decides (nobody else may have your color); on the Account page it is your saved choice.
  const saved = useMyPlayerColor()
  const selected = (compact ? mine?.color : null) ?? saved ?? 'orange'
  // A guest can't take a color somebody else has; a member can (a guest who had it gets another).
  const takenByOthers = new Set(compact && !isMember ? lobby?.players.filter((player) => player.id !== sessionId).map((player) => player.color) : [])

  const swatches = PLAYER_COLORS.map(({ id, label, hex }) => (
    <button
      key={id}
      type="button"
      className="color-picker__swatch"
      style={{ background: hex }}
      aria-pressed={selected === id}
      aria-label={label}
      title={takenByOthers.has(id) ? `${label} (taken)` : label}
      disabled={takenByOthers.has(id)}
      onClick={() => {
        playSound('menuSelect')
        setPlayerColor(user?.id ?? 'local', id === 'orange' ? null : id)
        sendLook({ color: id, ...(isMember ? { pattern: look.pattern, accent: look.accent } : {}) })
      }}
      {...menuMoveSound}
    />
  ))

  // In the lobby: just the swatches. On the Account page: a panel like the picture picker's.
  if (compact) {
    if (!playerColors || !lobby) return null // only rooms that have colors show the picker
    return (
      <div className="color-picker color-picker--compact" role="group" aria-label="Your color">
        {swatches}
      </div>
    )
  }
  return (
    <section className="pfp-picker" aria-labelledby="color-picker-title">
      <h2 id="color-picker-title" className="pfp-picker__title">Change your color</h2>
      <div className="pfp-picker__options color-picker" role="group" aria-label="Your color">
        {swatches}
      </div>
    </section>
  )
}
