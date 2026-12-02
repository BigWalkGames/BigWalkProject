import { useEffect } from 'react'
import { useAuth } from '../../hooks/auth/useAuth'
import { loadProfilePicture } from './profilePictureSync'

/**
 * Loads a Member's profile picture from their account at sign-in. Renders
 * nothing; mount once inside the auth provider.
 */
export function ProfilePictureLoader() {
  const { user, isMember } = useAuth()
  const memberId = isMember ? user?.id : undefined

  useEffect(() => {
    if (memberId) void loadProfilePicture(memberId)
  }, [memberId])

  return null
}
