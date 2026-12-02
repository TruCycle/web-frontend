import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

// SEC-TC-REL-08: the donor sees every request on a listing when the API sends `claims`.
let response
const load = createLoader({ '@/shared/lib/api/client': { apiRequest: async () => response } })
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

test('listing rows and the listing panel show the count and the request list', () => {
  const row = readSource('src/features/listings/ui/components/ListingRow.tsx')
  assert.match(row, /listingRequestSummary\(item\)/)
  assert.match(row, /countLabel/)
  const panel = readSource('src/features/listings/ui/components/ListingOffcanvas.tsx')
  assert.match(panel, /listingRequestSummary\(item\)/)
  assert.match(panel, /statusLabel/)
})
