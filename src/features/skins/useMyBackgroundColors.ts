import { useAuth } from '../../hooks/auth/useAuth'
import { useBackgroundColors, type BackgroundColors } from './backgroundColors'

const NONE: BackgroundColors = {}

/** The signed-in player's background colors. Guests always have the default background. */
export function useMyBackgroundColors(): BackgroundColors {
  const { user, isGuest } = useAuth()
  const saved = useBackgroundColors(user?.id ?? 'local')
  return isGuest ? NONE : saved
}
