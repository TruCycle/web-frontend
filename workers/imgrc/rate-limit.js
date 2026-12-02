/**
 * Per-client token bucket for the Vision Worker.
 *
 * Each isolate keeps its own buckets, so this is a best-effort limit: Cloudflare
 * may run several isolates, and each enforces the limit separately. For a limit
 * shared across isolates, add the optional Workers rate-limiting binding
 * (VISION_RATE_LIMITER) or a WAF rate-limiting rule; see the PR notes.
 */

export const RATE_LIMIT_PER_MINUTE = 60
export const RATE_LIMIT_MAX_KEYS = 10_000

export function createRateLimiter({
  limit = RATE_LIMIT_PER_MINUTE,
  windowMs = 60_000,
  maxKeys = RATE_LIMIT_MAX_KEYS,
  now = () => Date.now(),
} = {}) {
  const refillPerMs = limit / windowMs
  const buckets = new Map()

  return {
    /** Takes one token for `key`. Returns { allowed, retryAfterSeconds }. */
    take(key) {
      const at = now()
      let bucket = buckets.get(key)
      if (bucket) {
        buckets.delete(key)
        bucket.tokens = Math.min(limit, bucket.tokens + (at - bucket.updatedAt) * refillPerMs)
        bucket.updatedAt = at
      } else {
        if (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value)
        bucket = { tokens: limit, updatedAt: at }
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
