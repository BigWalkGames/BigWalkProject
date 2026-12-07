import { useEffect, useState } from 'react'
import { ProfilePicture } from '../../components/ProfilePicture/ProfilePicture'
import { computeNetWpm } from '../typing/stats/computeStats'
import { opponentProfile } from '../profile/profilePicture'
import { useMyProfilePicture } from '../profile/useMyProfilePicture'
import { colorStyle } from '../profile/playerColor'
import { raceFraction, type PlayerProfile } from './groupRace'

type Counts = { typed: number; correct: number; errors: number }
type Official = { wpm: number; accuracy: number } // accuracy as a percent (0-100)

const TICK_MS = 250

/**
 * The two player cards beside the words: YOU and OPPONENT with WPM and accuracy.
 * While racing the numbers are live (the opponent's are worked out from the progress the
 * server relays, so they are close, not exact). When the match ends the server's
 * official numbers replace them.
 */
export function PlayerCards({
  racing,
  startedAt,
  durationMs,
  me,
  opponent,
  myOfficial,
  theirOfficial,
  winner,
  theirProfile: given,
  myProfile,
  totalChars = 0,
}: {
  racing: boolean
  startedAt: number | null
  durationMs: number
  me: Counts
  opponent: { typed: number; correct: number }
  myOfficial?: Official
  theirOfficial?: Official
  winner: 'me' | 'them' | null
  /** The opponent's name and picture from the server. Without it (an older server) they are "Opponent". */
  theirProfile?: { name: string; picture: string | null; color?: string | null; pattern?: string | null; accent?: string | null }
  /** Your own color and pattern as the server settled them. */
  myProfile?: Pick<PlayerProfile, 'color' | 'pattern' | 'accent'>
  /** Length of the text, for the progress bars under the cards. */
  totalChars?: number
}) {
  const [now, setNow] = useState(0)
  const myPicture = useMyProfilePicture()
  const theirProfile = given ?? opponentProfile()

  useEffect(() => {
    if (!racing) return
    const id = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(id)
  }, [racing])

  const elapsedMs = racing && startedAt !== null ? Math.min(Math.max(0, now - startedAt), durationMs) : 0

  const live = (typed: number, correct: number, errors: number): Official | undefined =>
    typed === 0 || elapsedMs < 1000
      ? undefined
      : { wpm: Math.round(computeNetWpm(typed, errors, elapsedMs)), accuracy: Math.round((correct / typed) * 100) }

  const mine = myOfficial ?? live(me.typed, me.correct, me.errors)
  const theirs = theirOfficial ?? live(opponent.typed, opponent.correct, opponent.typed - opponent.correct)

  return (
    <div className="player-cards">
      <Card side="me" name="You" picture={myPicture} stats={mine} isWinner={winner === 'me'} progress={raceFraction(me.correct, totalChars)} look={myProfile} />
      <Card side="them" name={theirProfile.name} picture={theirProfile.picture} stats={theirs} isWinner={winner === 'them'} progress={raceFraction(opponent.correct, totalChars)} look={given} />
    </div>
  )
}

function Card({
  side,
  name,
  picture,
  stats,
  isWinner,
  progress,
  look,
}: {
  /** Matches the result box this card turns into at the end of the match (see useMatchEndMorph). */
  side: 'me' | 'them'
  name: string
  picture: string | null
  stats?: Official
  isWinner: boolean
  progress: number
  look?: { color?: string | null; pattern?: string | null; accent?: string | null }
}) {
  return (
    <div className={`player-card${look?.color ? ' has-color' : ''}${side === 'me' ? ' is-me-card' : ''}${isWinner ? ' is-winner' : ''}`} aria-label={`${name} stats`} data-morph={`card-${side}`} style={colorStyle(look?.color, look?.pattern, look?.accent)}>
      <span className="player-card__who">
        <span className="versus-pfp" data-morph={`pfp-${side}`}><ProfilePicture pictureId={picture} size="md" /></span>
        <span className="player-card__name" data-morph={`name-${side}`}>{name}</span>
      </span>
      <span className="player-card__stats">
        <span>{stats ? stats.wpm : '--'}<small> WPM</small></span>
        <span>{stats ? `${stats.accuracy}%` : '--'}<small> ACC</small></span>
      </span>
      <span className="race-bar" aria-hidden="true">
        <span style={{ width: `${Math.round(progress * 100)}%` }} />
      </span>
    </div>
  )
}
