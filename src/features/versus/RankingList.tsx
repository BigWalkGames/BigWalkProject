import { ProfilePicture } from '../../components/ProfilePicture/ProfilePicture'
import { useMyProfilePicture } from '../profile/useMyProfilePicture'
import { colorStyle } from '../profile/playerColor'
import { ordinal, profileOf, type PlayerProfile } from './groupRace'
import { CountUp } from './CountUp'

type Result = { wpm: number; accuracy: number; typed: number }

/**
 * The final standings of a race with more than two players: a podium for 1st, 2nd and 3rd, and
 * everyone else in rows below it, all on one screen (nothing scrolls). Same numbers as the two
 * result boxes of a 1v1: Net WPM and accuracy, counted up when the match ends.
 */
export function RankingList({
  ranking,
  results,
  sessionId,
  profiles,
  winner,
  animate,
  delayMs,
  durationMs,
}: {
  ranking: string[]
  results: Record<string, Result>
  sessionId: string | null
  profiles: Record<string, PlayerProfile>
  winner: string | null
  animate: boolean
  delayMs: number
  durationMs: number
}) {
  const myPicture = useMyProfilePicture()
  const count = { animate, delayMs, durationMs }
  const placed = ranking.map((id, index) => ({ id, index, result: results[id] })).filter((entry) => entry.result)
  const top = placed.slice(0, 3)
  const rest = placed.slice(3)
  // The podium: 2nd on the left, 1st in the middle (and highest), 3rd on the right.
  const podium = [top[1], top[0], top[2]].filter(Boolean)

  const look = (id: string) => {
    const profile = profileOf(profiles, id)
    return {
      profile,
      mine: id === sessionId,
      style: colorStyle(profile.color, profile.pattern, profile.accent),
      classes: [id === sessionId ? 'is-me' : '', winner === id ? 'is-win' : '', profile.color ? 'has-color' : '', profile.pattern ? 'has-pattern' : ''].filter(Boolean),
    }
  }
  const numbers = (result: Result) => (
    <span className="ranking__numbers">
      <span><strong><CountUp value={result.wpm} {...count} /></strong> WPM</span>
      <span><strong><CountUp value={result.accuracy} suffix="%" {...count} /></strong> acc</span>
    </span>
  )

  return (
    <div className="ranking" role="list" aria-label="Final standings" data-reveal>
      <div className="podium">
        {podium.map(({ id, index, result }) => {
          const { profile, mine, style, classes } = look(id)
          return (
            <div key={id} role="listitem" className={['podium__spot', `is-place-${index + 1}`, ...classes].join(' ')} style={style}>
              <span className="podium__place">{ordinal(index + 1)}</span>
              <ProfilePicture pictureId={mine ? myPicture : profile.picture} size="md" />
              <span className="podium__name">{mine ? 'You' : profile.name}</span>
              {profile.color && <span className="look-chip look-chip--wide" aria-hidden="true" />}
              {numbers(result)}
            </div>
          )
        })}
      </div>
      {rest.length > 0 && (
        <div className="ranking__rest">
          {rest.map(({ id, index, result }) => {
            const { profile, mine, style, classes } = look(id)
            return (
              <div key={id} role="listitem" className={['ranking__row', ...classes].join(' ')} style={style}>
                <span className="ranking__place">{ordinal(index + 1)}</span>
                <span className="ranking__who">
                  <ProfilePicture pictureId={mine ? myPicture : profile.picture} size="sm" />
                  <span className="ranking__name">{mine ? 'You' : profile.name}</span>
                  {profile.color && <span className="look-chip" aria-hidden="true" />}
                </span>
                {numbers(result)}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
