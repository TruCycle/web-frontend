import assert from 'node:assert/strict'
import { timingSafeEqual } from 'node:crypto'
import test from 'node:test'

// Cloudflare exposes crypto.subtle.timingSafeEqual; Node does not. Provide the
// same contract from node:crypto so the Worker's primary path is exercised.
if (typeof crypto.subtle.timingSafeEqual !== 'function') {
  Object.defineProperty(crypto.subtle, 'timingSafeEqual', {
    value: (a, b) => timingSafeEqual(Buffer.from(a), Buffer.from(b)),
    configurable: true,
  })
}

const { default: worker } = await import('../workers/imgrc/worker.js')
const { createRateLimiter } = await import('../workers/imgrc/rate-limit.js')

// Synthetic test-only secrets; never real values.
const SECRET = 'a'.repeat(64)
const WRONG = 'b'.repeat(64)
let ipCounter = 0
const freshIp = () => `198.51.100.${++ipCounter}`

function jpegForm() {
  const form = new FormData()
  form.append('image', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }), 'x.jpg')
  return form
}

function visionRequest({ ip = freshIp(), token, method = 'POST', body = jpegForm() } = {}) {
  const headers = { 'CF-Connecting-IP': ip }
  if (token !== undefined) headers.Authorization = `Bearer ${token}`
  return new Request('https://vision.example.test/', { method, headers, body: method === 'POST' ? body : undefined })
}

function fakeEnv(overrides = {}) {
  const calls = []
  return {
    calls,
    env: {
      VISION_WORKER_SECRET: SECRET,
      AI: { run: async (model, input) => { calls.push({ model, input }); return { response: '{"item_type":"chair"}' } } },
      ...overrides,
    },
  }
}

test('rejects non-POST methods', async () => {
  const { env } = fakeEnv()
  const response = await worker.fetch(visionRequest({ method: 'GET' }), env)
  assert.equal(response.status, 405)
})

test('fails closed with 503 when the secret is missing or malformed', async () => {
  for (const value of [undefined, '', 'short', 'A'.repeat(64)]) {
    const { env, calls } = fakeEnv({ VISION_WORKER_SECRET: value })
    const response = await worker.fetch(visionRequest({ token: SECRET }), env)
    assert.equal(response.status, 503)
    assert.equal(calls.length, 0)
  }
})

test('rejects a missing, malformed or wrong bearer token with 401', async () => {
  for (const token of [undefined, '', 'not-hex', WRONG, SECRET.toUpperCase(), `${SECRET}0`]) {
    const { env, calls } = fakeEnv()
    const response = await worker.fetch(visionRequest({ token }), env)
    assert.equal(response.status, 401, `token ${String(token).slice(0, 8)}`)
    assert.equal(calls.length, 0)
  }
})

test('accepts the correct bearer token and runs inference', async () => {
  const { env, calls } = fakeEnv()
  const response = await worker.fetch(visionRequest({ token: SECRET }), env)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { success: true, data: { item_type: 'chair' } })
  assert.equal(calls.length, 1)
})

test('the constant-time fallback works where timingSafeEqual is absent', async () => {
  const original = Object.getOwnPropertyDescriptor(crypto.subtle, 'timingSafeEqual')
  delete crypto.subtle.timingSafeEqual
  try {
    const { env } = fakeEnv()
    assert.equal((await worker.fetch(visionRequest({ token: SECRET }), env)).status, 200)
    assert.equal((await worker.fetch(visionRequest({ token: WRONG }), env)).status, 401)
  } finally {
    Object.defineProperty(crypto.subtle, 'timingSafeEqual', original)
  }
})

test('limits each IP to 120 authenticated requests a minute by default', async () => {
  const { env, calls } = fakeEnv()
  const ip = freshIp()
  for (let i = 0; i < 120; i++) {
    assert.equal((await worker.fetch(visionRequest({ ip, token: SECRET }), env)).status, 200, `request ${i + 1}`)
  }
  const limited = await worker.fetch(visionRequest({ ip, token: SECRET }), env)
  assert.equal(limited.status, 429)
  assert.ok(Number(limited.headers.get('Retry-After')) >= 1)
  assert.equal(calls.length, 120)
  // Another client is unaffected.
  assert.equal((await worker.fetch(visionRequest({ token: SECRET }), env)).status, 200)
})

test('unauthenticated floods do not use up the budget of a caller on the same IP', async () => {
  const keys = []
  const { env, calls } = fakeEnv({ VISION_RATE_LIMITER: { limit: async ({ key }) => { keys.push(key); return { success: true } } } })
  const ip = freshIp()
  for (let i = 0; i < 500; i++) {
    assert.equal((await worker.fetch(visionRequest({ ip, token: WRONG }), env)).status, 401, `bad request ${i + 1}`)
  }
  assert.equal((await worker.fetch(visionRequest({ ip }), env)).status, 401)
  // The shared binding is not consulted for requests that fail auth.
  assert.deepEqual(keys, [])
  assert.equal((await worker.fetch(visionRequest({ ip, token: SECRET }), env)).status, 200)
  assert.equal(calls.length, 1)
})

test('VISION_RATE_LIMIT_PER_MINUTE sets the per-IP limit', async () => {
  const { env } = fakeEnv({ VISION_RATE_LIMIT_PER_MINUTE: '3' })
  const ip = freshIp()
  for (let i = 0; i < 3; i++) assert.equal((await worker.fetch(visionRequest({ ip, token: SECRET }), env)).status, 200)
  assert.equal((await worker.fetch(visionRequest({ ip, token: SECRET }), env)).status, 429)
})

test('an invalid VISION_RATE_LIMIT_PER_MINUTE falls back to 120', async () => {
  for (const value of ['', '0', '-5', '2.5', 'abc', '1e3', '1000000']) {
    const { env } = fakeEnv({ VISION_RATE_LIMIT_PER_MINUTE: value })
    const ip = freshIp()
    for (let i = 0; i < 120; i++) {
      assert.equal((await worker.fetch(visionRequest({ ip, token: SECRET }), env)).status, 200, `value ${JSON.stringify(value)}, request ${i + 1}`)
    }
    assert.equal((await worker.fetch(visionRequest({ ip, token: SECRET }), env)).status, 429, `value ${JSON.stringify(value)}`)
  }
})

test('honours the optional shared rate-limit binding', async () => {
  const keys = []
  const { env, calls } = fakeEnv({ VISION_RATE_LIMITER: { limit: async ({ key }) => { keys.push(key); return { success: false } } } })
  const ip = freshIp()
  const response = await worker.fetch(visionRequest({ ip, token: SECRET }), env)
  assert.equal(response.status, 429)
  assert.deepEqual(keys, [ip])
  assert.equal(calls.length, 0)
})

test('token bucket refills over time and bounds its key count', () => {
  let now = 0
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, maxKeys: 3, now: () => now })
  assert.equal(limiter.take('a').allowed, true)
  assert.equal(limiter.take('a').allowed, true)
  const denied = limiter.take('a')
  assert.equal(denied.allowed, false)
  assert.equal(denied.retryAfterSeconds, 30)
  now = 30_000
  assert.equal(limiter.take('a').allowed, true)
  assert.equal(limiter.take('a').allowed, false)
  for (const key of ['b', 'c', 'd', 'e']) limiter.take(key)
  assert.equal(limiter.size, 3)
})

test('a clock that goes backwards does not drain the bucket', () => {
  let now = 60_000
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => now })
  assert.equal(limiter.take('a').allowed, true)
  now = 0
  assert.equal(limiter.take('a').allowed, true)
  assert.equal(limiter.take('a').allowed, false)
  // Back to the original time: no refill is owed for the backwards jump.
  now = 60_000
  assert.equal(limiter.take('a').allowed, false)
  now = 90_000
  assert.equal(limiter.take('a').allowed, true)
})

test('a non-finite clock reading does not poison the bucket', () => {
  let now = 0
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => now })
  assert.equal(limiter.take('a').allowed, true)
  now = Number.NaN
  const during = limiter.take('a')
  assert.equal(during.allowed, true)
  const denied = limiter.take('a')
  assert.equal(denied.allowed, false)
  assert.ok(Number.isFinite(denied.retryAfterSeconds) && denied.retryAfterSeconds >= 1)
  now = 60_000
  assert.equal(limiter.take('a').allowed, true)
  now = Number.POSITIVE_INFINITY
  limiter.take('fresh')
  now = 120_000
  assert.equal(limiter.take('fresh').allowed, true)
})

test('an existing bucket still refills after an Infinity clock reading', () => {
  let now = 0
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => now })
  assert.equal(limiter.take('a').allowed, true)
  assert.equal(limiter.take('a').allowed, true)
  // An Infinity reading must neither refill the bucket nor move its timestamp.
  now = Number.POSITIVE_INFINITY
  while (limiter.take('a').allowed) { /* drain anything an Infinity reading handed out */ }
  now = 60_000
  assert.equal(limiter.take('a').allowed, true, 'bucket refills once the clock is finite again')
})

test('Vision Worker deploy scripts use one exact wrangler version', async () => {
  const { readFile } = await import('node:fs/promises')
  const { scripts } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.match(scripts['vision:wrangler'] ?? '', /^npx --yes wrangler@\d+\.\d+\.\d+$/)
  for (const name of ['vision:deploy', 'vision:deploy:staging']) {
    assert.match(scripts[name] ?? '', /^npm run vision:wrangler -- deploy --config workers\/imgrc\/wrangler\.toml/, name)
  }
  assert.match(scripts['vision:deploy:staging'], / --env staging$/)
  assert.doesNotMatch(scripts['vision:deploy'], /--env/)
})
