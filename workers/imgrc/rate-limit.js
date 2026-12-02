/**
 * Per-client token bucket for the Vision Worker.
 *
 * Each isolate keeps its own buckets, so this is a best-effort limit: Cloudflare
 * may run several isolates, and each enforces the limit separately. For a limit
 * shared across isolates, add the optional Workers rate-limiting binding
 * (VISION_RATE_LIMITER) or a WAF rate-limiting rule; see the PR notes.
 */

export const DEFAULT_RATE_LIMIT_PER_MINUTE = 120
export const MAX_RATE_LIMIT_PER_MINUTE = 10_000
export const RATE_LIMIT_MAX_KEYS = 10_000

/**
 * Reads VISION_RATE_LIMIT_PER_MINUTE. Anything other than a whole number from 1
 * to MAX_RATE_LIMIT_PER_MINUTE falls back to the default.
 */
export function parseRateLimit(value) {
  if (typeof value !== 'string' || !/^[0-9]{1,6}$/.test(value.trim())) return DEFAULT_RATE_LIMIT_PER_MINUTE
  const limit = Number(value.trim())
  return limit >= 1 && limit <= MAX_RATE_LIMIT_PER_MINUTE ? limit : DEFAULT_RATE_LIMIT_PER_MINUTE
}

export function createRateLimiter({
  limit = DEFAULT_RATE_LIMIT_PER_MINUTE,
  windowMs = 60_000,
  maxKeys = RATE_LIMIT_MAX_KEYS,
  now = () => Date.now(),
} = {}) {
  const refillPerMs = limit / windowMs
  const buckets = new Map()

  return {
    limit,
    /** Takes one token for `key`. Returns { allowed, retryAfterSeconds }. */
    take(key) {
      const reading = now()
      const at = Number.isFinite(reading) ? reading : null
      let bucket = buckets.get(key)
      if (bucket) {
        buckets.delete(key)
        // Clamp the clock: a reading that is not a number or goes backwards
        // refills nothing and leaves the timestamp alone, and a forward jump
        // refills at most one full window.
        if (at !== null && at > bucket.updatedAt) {
          const elapsed = Math.min(at - bucket.updatedAt, windowMs)
          bucket.tokens = Math.min(limit, bucket.tokens + elapsed * refillPerMs)
          bucket.updatedAt = at
        }
      } else {
        if (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value)
        bucket = { tokens: limit, updatedAt: at ?? 0 }
      }
      // Re-inserting keeps the Map in least-recently-used order for eviction.
      buckets.set(key, bucket)
      if (bucket.tokens >= 1) {
        bucket.tokens -= 1
        return { allowed: true, retryAfterSeconds: 0 }
      }
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((1 - bucket.tokens) / refillPerMs / 1000)) }
    },
    get size() {
      return buckets.size
    },
  }
}
