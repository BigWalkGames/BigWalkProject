import { getSupabase } from '../../lib/supabase'
import {
  PROFILE_PICTURES,
  getProfilePicture,
  setProfilePicture,
  type ProfilePictureId,
} from './profilePicture'

/**
 * Keeps a Member's profile picture on their account (M8), so it follows them
 * to any device. The store in profilePicture.ts stays the source for rendering
 * and works as this device's cache. Guests and signed-out players only use the
 * store.
 *
 * The database names pictures by the rows of `users.profile_pics`: 'Default'
 * plus each picture's label ('Bear', 'Bird', ...). `set_profile_pic` rejects
 * any other name, so the labels in PROFILE_PICTURES must match those rows.
 */
const DEFAULT_NAME = 'Default'

/** The database name for a picture (null is the default silhouette). */
export function toDatabaseName(id: ProfilePictureId | null): string {
  if (!id) return DEFAULT_NAME
  return PROFILE_PICTURES.find((picture) => picture.id === id)!.label
}

/**
 * The picture for a database name: an id, null for 'Default', or undefined for
 * a name this client doesn't know (e.g. one added after this build).
 */
export function fromDatabaseName(name: unknown): ProfilePictureId | null | undefined {
  if (name === DEFAULT_NAME) return null
  return PROFILE_PICTURES.find((picture) => picture.label === name)?.id
}

/** Saves run one at a time, so the account always ends on the last pick. */
let saving: Promise<void> = Promise.resolve()

/** Reads the Member's picture from their account into the store. */
export async function loadProfilePicture(userId: string): Promise<void> {
  const before = getProfilePicture(userId)
  let name: unknown
  try {
    const { data, error } = await getSupabase().rpc('get_profile_pic')
    if (error) throw error
    name = data
  } catch (error) {
    console.warn('[profile] load failed; using this device’s picture', error)
    return
  }
  // A pick made while loading wins; its save is already on the way.
  if (getProfilePicture(userId) !== before) return
  // A name this client doesn't know keeps the current picture.
  const id = fromDatabaseName(name)
  if (id !== undefined) setProfilePicture(userId, id)
}

/**
 * Shows a picture right away, and saves it to the account for Members.
 * A failed save keeps the picture on this device until the next load.
 */
export function chooseProfilePicture(
  userId: string,
  id: ProfilePictureId | null,
  isMember: boolean,
): Promise<void> {
  setProfilePicture(userId, id)
  if (!isMember) return Promise.resolve()

  saving = saving.then(async () => {
    try {
      const { error } = await getSupabase().rpc('set_profile_pic', {
        p_profile_pic: toDatabaseName(id),
      })
      if (error) throw error
    } catch (error) {
      console.warn('[profile] save failed; kept on this device only', error)
    }
  })
  return saving
}
