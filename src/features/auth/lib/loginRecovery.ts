import { ApiError } from '@/shared/types/network'

export function isInactiveAccountError(caughtError: unknown): boolean {
  return caughtError instanceof ApiError && caughtError.statusCode === 401 && /not active/i.test(caughtError.message)
}
