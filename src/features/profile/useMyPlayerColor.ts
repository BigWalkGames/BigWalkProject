import { useAuth } from '../../hooks/auth/useAuth'
import { usePlayerColor, type PlayerColorId } from './playerColor'

/** The signed-in player's highlight color (Guest or Member), or null for the default. */
export function useMyPlayerColor(): PlayerColorId | null {
  const { user } = useAuth()
  return usePlayerColor(user?.id ?? 'local')
}
