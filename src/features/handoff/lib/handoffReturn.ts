import { env } from '@/shared/lib/config/env'
import { HANDOFF_PATH } from './handoffLink'
import { readPendingHandoffToken } from './handoffPending'

/**
 * After sign-in or sign-up lands on the default dashboard, resume a handoff
 * this tab started (a scanned /handoff link waiting for sign-in). Any other
 * explicit return path wins. Flag off: the path is returned unchanged.
 */
export function withPendingHandoff(path: string): string {
  if (env.enableHandoffV2 !== true || path !== '/dashboard') return path
  return readPendingHandoffToken() ? HANDOFF_PATH : path
}
