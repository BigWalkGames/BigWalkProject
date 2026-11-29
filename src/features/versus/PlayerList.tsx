import { useEffect, useState } from 'react'
import { ProfilePicture } from '../../components/ProfilePicture/ProfilePicture'
import { useMyProfilePicture } from '../profile/useMyProfilePicture'
import { colorStyle } from '../profile/playerColor'
import { liveStats, profileOf, raceFraction, type PlayerProfile } from './groupRace'

type Counts = { typed: number; correct: number; errors?: number }
type Official = { wpm: number; accuracy: number }

const TICK_MS = 250

/**
 * The players in a race with more than two (Custom Game with a higher limit, or Party):
 * one compact row each with the picture, the name, live WPM and accuracy, and a bar for how
 * far along the text they are. You are first, then the others in the order they joined.
 * Like the two cards in a 1v1, the others' numbers are worked out from the progress the server
 * relays, so they are close, not exact; the server's official numbers replace them at the end.
 */
export function PlayerList({
  playerIds,
  sessionId,
  profiles,
  me,
  others,
  leftIds,
  racing,
  startedAt,
  durationMs,
  totalChars,
  official,
  winner,
}: {
  playerIds: string[]
  sessionId: string | null
  profiles: Record<string, PlayerProfile>
  me: Counts
  others: Record<string, { typed: number; correct: number }>
  leftIds: string[]
  racing: boolean
  startedAt: number | null
  durationMs: number
  totalChars: number
  /** The server's official numbers, once the match is over. */
  official?: Record<string, Official>
  winner: string | null
}) {
  const [now, setNow] = useState(0)
  const myPicture = useMyProfilePicture()

  useEffect(() => {
    if (!racing) return
    const id = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(id)
  }, [racing])

  const elapsedMs = racing && startedAt !== null ? Math.min(Math.max(0, now - startedAt), durationMs) : 0
  const ordered = [...playerIds.filter((id) => id === sessionId), ...playerIds.filter((id) => id !== sessionId)]

  return (
    <ul className="player-list" aria-label="Players">
      {ordered.map((id) => {
        const mine = id === sessionId
        const profile = profileOf(profiles, id)
        const counts = mine ? me : { ...(others[id] ?? { typed: 0, correct: 0 }), errors: (others[id]?.typed ?? 0) - (others[id]?.correct ?? 0) }
        const stats = official?.[id] ?? liveStats(counts.typed, counts.correct, counts.errors ?? 0, elapsedMs)
        const left = leftIds.includes(id)
        const classes = ['player-row', mine ? 'is-me' : '', left ? 'is-left' : '', winner === id ? 'is-winner' : '', profile.color ? 'has-color' : '', profile.pattern ? 'has-pattern' : ''].filter(Boolean).join(' ')
        return (
          <li key={id} className={classes} style={colorStyle(profile.color, profile.pattern, profile.accent)}>
            <span className="player-row__who">
              <ProfilePicture pictureId={mine ? myPicture : profile.picture} size="sm" />
              <span className="player-row__name">{mine ? 'You' : profile.name}</span>
            </span>
            <span className="player-row__stats">
              {left ? (
                'Left'
              ) : (
                <>
                  <span>{stats ? stats.wpm : '--'}<small> WPM</small></span>
                  <span>{stats ? `${stats.accuracy}%` : '--'}<small> ACC</small></span>
                </>
              )}
            </span>
            <span className="player-row__bar" aria-hidden="true">
              <span style={{ width: `${Math.round(raceFraction(counts.correct, totalChars) * 100)}%` }} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}
