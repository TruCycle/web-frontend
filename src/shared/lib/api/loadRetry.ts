import { ApiError } from '@/shared/types/network'

/** Failures worth another try: network, timeout, busy or rate-limited server, sign-in check that could not finish. */
export function isTransientLoadError(error: unknown): boolean {
  if (error instanceof TypeError) return true
  if (error instanceof ApiError) return error.statusCode === 408 || error.statusCode === 429 || error.statusCode >= 500
  return error instanceof Error && (error.name === 'RequestTimeoutError' || error.name === 'SessionUnavailableError')
}

const DELAYS_MS = [1000, 3000]

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Runs a read up to three times, waiting 1 s then 3 s between attempts.
 * Only for GET loads: sign-in (401) and other client errors are never retried.
 */
export async function withLoadRetry<T>(
  operation: () => Promise<T>,
  options: { readonly signal?: AbortSignal; readonly wait?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  const wait = options.wait ?? sleep
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation()
    } catch (error) {
      if (options.signal?.aborted || attempt >= DELAYS_MS.length || !isTransientLoadError(error)) throw error
      await wait(DELAYS_MS[attempt]!)
      if (options.signal?.aborted) throw error
    }
  }
}
