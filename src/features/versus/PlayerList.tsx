import { useEffect, useState } from 'react'
import { ProfilePicture } from '../../components/ProfilePicture/ProfilePicture'
import { useMyProfilePicture } from '../profile/useMyProfilePicture'
import { colorStyle } from '../profile/playerColor'
import { liveStats, ordinal, profileOf, raceFraction, type PlayerProfile } from './groupRace'

type Counts = { typed: number; correct: number; errors?: number }
type Official = { wpm: number; accuracy: number }

const TICK_MS = 250

/**
 * The players in a race with more than two (Custom Game with a higher limit, or Party):
 * the top three (by how far along the text they are) in compact rows with the picture, the name,
 * live WPM and accuracy, and a progress bar, so the list never has to scroll. If you are not in
 * the top three your own row is added at the bottom with your place.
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
  const progressOf = (id: string) => (id === sessionId ? me.correct : (others[id]?.correct ?? 0))
  // Furthest along first; on a tie you come first, then the order they joined (the sort is stable).
  const ranked = playerIds
    .filter((id) => !leftIds.includes(id))
    .sort((a, b) => progressOf(b) - progressOf(a) || Number(b === sessionId) - Number(a === sessionId))
  const shown = ranked.slice(0, 3)
  if (sessionId && ranked.includes(sessionId) && !shown.includes(sessionId)) shown.push(sessionId)
  const hidden = ranked.length - shown.length

  return (
    <ul className="player-list" aria-label="Players">
      {shown.map((id) => {
        const mine = id === sessionId
        const profile = profileOf(profiles, id)
        const counts = mine ? me : { ...(others[id] ?? { typed: 0, correct: 0 }), errors: (others[id]?.typed ?? 0) - (others[id]?.correct ?? 0) }
        const stats = official?.[id] ?? liveStats(counts.typed, counts.correct, counts.errors ?? 0, elapsedMs)
        const place = ranked.indexOf(id) + 1
        const classes = ['player-row', mine ? 'is-me' : '', winner === id ? 'is-winner' : '', profile.color ? 'has-color' : '', profile.pattern ? 'has-pattern' : ''].filter(Boolean).join(' ')
        return (
          <li key={id} className={classes} style={colorStyle(profile.color, profile.pattern, profile.accent)}>
            <span className="player-row__place">{ordinal(place)}</span>
            <span className="player-row__who">
              <ProfilePicture pictureId={mine ? myPicture : profile.picture} size="sm" />
              <span className="player-row__name">{mine ? 'You' : profile.name}</span>
            </span>
            <span className="player-row__stats">
              <span>{stats ? stats.wpm : '--'}<small> WPM</small></span>
              <span>{stats ? `${stats.accuracy}%` : '--'}</span>
            </span>
            <span className="player-row__bar" aria-hidden="true">
              <span style={{ width: `${Math.round(raceFraction(counts.correct, totalChars) * 100)}%` }} />
            </span>
          </li>
        )
      })}
      {hidden > 0 && <li className="player-list__more">+{hidden} more racing</li>}
    </ul>
  )
}
