import { ProfilePicture } from '../../components/ProfilePicture/ProfilePicture'
import { useMyProfilePicture } from '../profile/useMyProfilePicture'
import { colorStyle } from '../profile/playerColor'
import { ordinal, profileOf, type PlayerProfile } from './groupRace'
import { CountUp } from './CountUp'

type Result = { wpm: number; accuracy: number; typed: number }

/**
 * The final standings of a race with more than two players, best first. Same numbers as the
 * two result boxes of a 1v1: Net WPM and accuracy, counted up when the match ends.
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
  return (
    <ol className="ranking" aria-label="Final standings" data-reveal>
      {ranking.map((id, index) => {
        const result = results[id]
        if (!result) return null
        const mine = id === sessionId
        const profile = profileOf(profiles, id)
        const classes = ['ranking__row', mine ? 'is-me' : '', winner === id ? 'is-win' : '', profile.color ? 'has-color' : '', profile.pattern ? 'has-pattern' : ''].filter(Boolean).join(' ')
        return (
          <li key={id} className={classes} style={colorStyle(profile.color, profile.pattern, profile.accent)}>
            <span className="ranking__place">{ordinal(index + 1)}</span>
            <span className="ranking__who">
              <ProfilePicture pictureId={mine ? myPicture : profile.picture} size="sm" />
              <span className="ranking__name">{mine ? 'You' : profile.name}</span>
              {profile.color && <span className="look-chip" aria-hidden="true" />}
            </span>
            <span className="ranking__numbers">
              <span><strong><CountUp value={result.wpm} {...count} /></strong> WPM</span>
              <span><strong><CountUp value={result.accuracy} suffix="%" {...count} /></strong> acc</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
