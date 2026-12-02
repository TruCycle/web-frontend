import { ActionRetryRequiredError, RequestTimeoutError } from '@/shared/lib/api/client'
import { ApiError } from '@/shared/types/network'

export type HandoffFailure =
  | 'unavailable'
  | 'invalid-request'
  | 'signed-out'
  | 'wrong-account'
  | 'expired-or-used'
  | 'not-found'
  | 'conflict'
  | 'rate-limited'
  | 'retry'
  | 'timeout'
  | 'invalid-response'
  | 'error'

export class HandoffResponseError extends Error {
  constructor() { super('The handoff response could not be read.'); this.name = 'HandoffResponseError' }
}

/**
 * Outcomes where the request may have reached the server and completed
 * (timeout, 5xx, unreadable response, network failure). A later 410 then
 * means "may already be complete", not "ask for a new code".
 */
export function isUncertainFailure(failure: HandoffFailure): boolean {
  return failure === 'timeout' || failure === 'error' || failure === 'invalid-response'
}

/** Maps any thrown value to a screen. Raw status codes and bodies are never shown. */
export function classifyHandoffError(error: unknown): HandoffFailure {
  if (error instanceof ActionRetryRequiredError) return 'retry'
  if (error instanceof RequestTimeoutError) return 'timeout'
  if (error instanceof HandoffResponseError) return 'invalid-response'
  if (!(error instanceof ApiError)) return 'error'
  const code = error.code?.toUpperCase()
  switch (error.statusCode) {
    case 400: return 'invalid-request'
    case 401: return 'signed-out'
    case 403: return 'wrong-account'
    // Any coded 404 is a real answer. Only an uncoded one (route absent, backend flag off) means unavailable.
    case 404: return code ? 'not-found' : 'unavailable'
    case 409: return 'conflict'
    case 410: return 'expired-or-used'
    case 429: return 'rate-limited'
    default: return 'error'
  }
}
