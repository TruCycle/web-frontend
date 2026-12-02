import { ActionRetryRequiredError, RequestTimeoutError } from '@/shared/lib/api/client'
import { ApiError } from '@/shared/types/network'

export type HandoffFailure =
  | 'unavailable'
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

/** Maps any thrown value to a screen. Raw status codes and bodies are never shown. */
export function classifyHandoffError(error: unknown): HandoffFailure {
  if (error instanceof ActionRetryRequiredError) return 'retry'
  if (error instanceof RequestTimeoutError) return 'timeout'
  if (error instanceof HandoffResponseError) return 'invalid-response'
  if (!(error instanceof ApiError)) return 'error'
  const code = error.code?.toUpperCase()
  switch (error.statusCode) {
    case 401: return 'signed-out'
    case 403: return 'wrong-account'
    case 404: return code === 'NOT_FOUND' ? 'not-found' : 'unavailable'
    case 409: return 'conflict'
    case 410: return 'expired-or-used'
    case 429: return 'rate-limited'
    default: return 'error'
  }
}
