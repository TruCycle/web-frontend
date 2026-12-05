import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

// F-04: a failed list or stats load retries in the page and shows an error, never an empty "none yet" state.
const load = createLoader({ '@/shared/lib/api/client': { apiRequest: async () => ({ data: {} }) } })
const retry = () => load('src/shared/lib/api/loadRetry.ts')
const { ApiError } = load('src/shared/types/network.ts')
const noWait = async () => {}

function flaky(errors, value = 'ok') {
  let calls = 0
  const operation = async () => {
    calls++
    if (calls <= errors.length) throw errors[calls - 1]
    return value
  }
  return { operation, calls: () => calls }
}

test('transient failures are retried until the load succeeds', async () => {
  const { withLoadRetry } = retry()
  for (const failure of [new TypeError('Failed to fetch'), new ApiError('Busy', 503), new ApiError('Slow down', 429),
    Object.assign(new Error('timed out'), { name: 'RequestTimeoutError' }), Object.assign(new Error('x'), { name: 'SessionUnavailableError' })]) {
    const run = flaky([failure, failure])
    assert.equal(await withLoadRetry(run.operation, { wait: noWait }), 'ok')
    assert.equal(run.calls(), 3)
  }
})

test('gives up after three attempts and keeps the last error', async () => {
  const { withLoadRetry } = retry()
  const run = flaky([new ApiError('a', 503), new ApiError('b', 503), new ApiError('c', 503)])
  await assert.rejects(withLoadRetry(run.operation, { wait: noWait }), /c/)
  assert.equal(run.calls(), 3)
})

test('sign-in and client errors are not retried', async () => {
  const { withLoadRetry } = retry()
  for (const failure of [new ApiError('Sign in again', 401), new ApiError('Forbidden', 403), new ApiError('Bad', 400)]) {
    const run = flaky([failure])
    await assert.rejects(withLoadRetry(run.operation, { wait: noWait }))
    assert.equal(run.calls(), 1)
  }
})

test('a cancelled load stops retrying', async () => {
  const { withLoadRetry } = retry()
  const controller = new AbortController()
  const run = flaky([new ApiError('Busy', 503), new ApiError('Busy', 503)])
  await assert.rejects(withLoadRetry(run.operation, { wait: async () => controller.abort(), signal: controller.signal }))
  assert.equal(run.calls(), 1)
})

test('collected items and dashboard stats use the retry and show an error, not "none yet"', () => {
  assert.match(readSource('src/features/collected/hooks/useCollectedItems.ts'), /withLoadRetry\(/)
  assert.match(readSource('src/features/home/hooks/useCollectorDashboard.ts'), /withLoadRetry\(/)
  assert.match(readSource('src/features/home/ui/Dashboard.tsx'), /withLoadRetry\(/)
  const page = readSource('src/features/collected/ui/CollectedItemsPage.tsx')
  assert.match(page, /!isLoading && !hasItems && !error \?/)
  assert.match(page, /Try again/)
})
