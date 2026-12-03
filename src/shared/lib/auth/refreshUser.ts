import type { AuthUser } from '@/features/auth/types'
import { captureStoredSession, isCurrentSession, storeUser } from './session'

/** Re-reads the signed-in user and stores it only while the same session is still current. */
export async function refreshStoredUser(fetchUser: () => Promise<AuthUser>): Promise<AuthUser | null> {
  const capture = captureStoredSession()
  if (!capture) return null
  const user = await fetchUser()
  // Ignore the answer if the session changed (sign-out, another account, a new sign-in) meanwhile.
  if (!isCurrentSession(capture) || user.id !== capture.session.user.id) return null
  storeUser(user, capture.session.persistMode)
  return user
}
