import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

// SEC-TC-REL-08: the donor sees every request on a listing when the API sends `claims`.
let response
const load = createLoader({ '@/shared/lib/analytics/posthogAnalytics': { beginInvestorAction: () => () => {} }, '@/shared/lib/api/client': { apiRequest: async () => response } })
const api = () => load('src/features/listings/api/listingsApi.ts')
const requests = () => load('src/features/listings/ui/listingRequests.ts')

const ids = (claims) => [...claims].map((claim) => claim.id)
const collector = (id, name) => ({ id, name, profile_image: null })
const entry = (id, status, name, extra = {}) => ({ id, status, approved_at: null, completed_at: null, collector: collector(`${id}-c`, name), ...extra })
const listing = (fields) => ({ id: 'item-1', title: 'Lamp', status: 'active', ...fields })

async function fetchOne(fields) {
  response = { data: { items: [listing(fields)], pagination: { page: 1, limit: 20, total: 1, total_pages: 1 } } }
  return (await api().fetchDonorListings()).items[0]
}

test('keeps every claim in the server order (approved, then pending oldest first, then the rest)', async () => {
  const claims = [
    entry('a', 'approved', 'Ann Approved', { approved_at: '2026-11-06T00:00:00.000Z' }),
    entry('p1', 'pending_approval', 'Pat Older'),
    entry('p2', 'pending_approval', 'Pip Newer'),
    entry('d', 'complete', 'Dee Done', { completed_at: '2026-11-07T00:00:00.000Z' }),
    entry('r', 'rejected', 'Rae Rejected'),
  ]
  const item = await fetchOne({ claim: claims[3], claims })
  assert.deepEqual(ids(item.claims), ['a', 'p1', 'p2', 'd', 'r'])
  assert.equal(item.allClaimsListed, true)
  // The listing status still follows the single `claim`, exactly as today.
  assert.equal(item.claimStatus, 'complete')

  const summary = requests().listingRequestSummary(item)
  assert.equal(summary.count, 5)
  assert.equal(summary.countLabel, '5 requests')
  assert.deepEqual([...summary.entries].map(({ name, statusLabel }) => [name, statusLabel]), [
    ['Ann Approved', 'Approved'], ['Pat Older', 'Pending'], ['Pip Newer', 'Pending'], ['Dee Done', 'Completed'], ['Rae Rejected', 'Rejected'],
  ])
})

test('one request reads in the singular; an empty claims array is a real zero', async () => {
  const one = await fetchOne({ claim: entry('p1', 'pending_approval', 'Pat'), claims: [entry('p1', 'pending_approval', 'Pat')] })
  assert.equal(requests().listingRequestSummary(one).countLabel, '1 request')
  const none = await fetchOne({ claim: null, claims: [] })
  assert.equal(none.allClaimsListed, true)
  assert.equal(requests().listingRequestSummary(none).count, 0)
  assert.equal(none.claimStatus, null)
})

test('without claims the single claim is used exactly as today and no count is shown', async () => {
  const item = await fetchOne({ claim: entry('p1', 'pending_approval', 'Pat') })
  assert.equal(item.allClaimsListed, false)
  assert.deepEqual(ids(item.claims), ['p1'])
  assert.equal(item.claimStatus, 'pending_approval')
  assert.equal(requests().listingRequestSummary(item), null)
})

test('the row count covers only active requests (pending and approved); the list keeps every status', async () => {
  const claims = [
    entry('a', 'approved', 'Ann'), entry('p1', 'pending_approval', 'Pat'), entry('p2', 'pending', 'Pip'),
    entry('d', 'complete', 'Dee'), entry('r', 'rejected', 'Rae'), entry('c', 'cancelled', 'Cal'),
  ]
  const summary = requests().listingRequestSummary(await fetchOne({ claim: claims[0], claims }))
  assert.equal(summary.activeCount, 3)
  assert.equal(summary.activeCountLabel, '3 requests')
  assert.equal(summary.count, 6)
  assert.equal(summary.listHeading, 'All requests (6)')
  assert.deepEqual([...summary.entries].map(({ id, statusLabel }) => `${id}:${statusLabel}`),
    ['a:Approved', 'p1:Pending', 'p2:Pending', 'd:Completed', 'r:Rejected', 'c:Cancelled'])

  const one = requests().listingRequestSummary(await fetchOne({ claim: claims[1], claims: [claims[1], claims[4]] }))
  assert.equal(one.activeCountLabel, '1 request')
  const closed = requests().listingRequestSummary(await fetchOne({ claim: claims[4], claims: [claims[3], claims[4]] }))
  assert.equal(closed.activeCount, 0)
  assert.equal(closed.activeCountLabel, null)
})

test('row subtitle suffix shows the active count only when there is one, and nothing without claims', async () => {
  const suffix = (item) => requests().listingRequestSuffix(item)
  assert.equal(suffix(await fetchOne({ claim: entry('p1', 'pending_approval', 'Pat'), claims: [entry('p1', 'pending_approval', 'Pat'), entry('r', 'rejected', 'Rae')] })), ' - 1 request')
  assert.equal(suffix(await fetchOne({ claim: entry('r', 'rejected', 'Rae'), claims: [entry('r', 'rejected', 'Rae')] })), '')
  assert.equal(suffix(await fetchOne({ claim: entry('p1', 'pending_approval', 'Pat') })), '')
})
