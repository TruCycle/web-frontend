import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

// F-02: "Leave a Review" opens a working review form; collectors and donors can review after a completed handoff.
let requests = [], response = { data: { id: 'review-1' } }
const load = createLoader({ '@/shared/lib/analytics/posthogAnalytics': { beginInvestorAction: () => () => {} }, '@/shared/lib/api/client': { apiRequest: async (...args) => { requests.push(args); return response } } })
const reviews = () => load('src/features/reviews/api/reviewsApi.ts')
const targets = () => load('src/features/reviews/lib/reviewTargets.ts')
const items = () => load('src/features/items/api/itemsApi.ts')
const plain = (value) => JSON.parse(JSON.stringify(value))

test('a review posts the target, a whole-star rating and the trimmed comment', async () => {
  requests = []
  await reviews().submitReview({ targetUserId: 'donor-1', rating: 4, comment: '  Lovely chair  ' })
  assert.equal(requests.length, 1)
  assert.equal(requests[0][0], '/reviews')
  assert.equal(requests[0][1].method, 'POST')
  assert.deepEqual(plain(requests[0][1].body), { target_user_id: 'donor-1', rating: 4, comment: 'Lovely chair' })
})

test('a blank comment is left out and a bad rating is never sent', async () => {
  requests = []
  await reviews().submitReview({ targetUserId: 'donor-1', rating: 5, comment: '   ' })
  assert.deepEqual(plain(requests[0][1].body), { target_user_id: 'donor-1', rating: 5 })
  for (const rating of [0, 6, 2.5, Number.NaN]) {
    await assert.rejects(reviews().submitReview({ targetUserId: 'donor-1', rating }), /rating/i)
  }
  assert.equal(requests.length, 1)
})

test('collected items keep the donor id so the collector can review them', async () => {
  response = { data: { items: [{ claim_id: 'c1', claim_status: 'complete', item: { id: 'i1', title: 'Chair', owner: { id: 'donor-1', name: 'Community member' } } }] } }
  const result = await items().fetchCollectedItems()
  assert.equal(result.items[0].item.ownerId, 'donor-1')
  response = { data: { id: 'review-1' } }
})

test('only a completed handoff offers a review, to the right person', () => {
  const { collectorReviewTarget, donorReviewTargets } = targets()
  const collected = (claimStatus, ownerId = 'donor-1') => ({ claimStatus, item: { ownerId, ownerName: 'Community member' } })
  assert.deepEqual(plain(collectorReviewTarget(collected('complete'))), { userId: 'donor-1', name: 'Community member' })
  assert.deepEqual(plain(collectorReviewTarget(collected('completed'))), { userId: 'donor-1', name: 'Community member' })
  for (const status of ['approved', 'pending_approval', 'rejected']) assert.equal(collectorReviewTarget(collected(status)), null)
  assert.equal(collectorReviewTarget(collected('complete', null)), null)
  const claim = (id, status, collector) => ({ id, status, collector })
  const listing = { claims: [claim('a', 'complete', { id: 'col-1', name: 'Jane' }), claim('b', 'approved', { id: 'col-2', name: 'Sam' }), claim('c', 'complete', null)] }
  assert.deepEqual(plain(donorReviewTargets(listing)), [{ userId: 'col-1', name: 'Jane' }])
})

test('the dialog, the collected list and the donor panel all open the review form', () => {
  const success = readSource('src/shared/ui/modal/CollectionSuccessDialog.tsx')
  assert.match(success, /onLeaveReview/)
  assert.match(success, /onClick=\{onLeaveReview \?\? onClose\}/)
  const page = readSource('src/features/collected/ui/CollectedItemsPage.tsx')
  assert.match(page, /<ReviewDialog/)
  assert.match(page, /collectorReviewTarget\(/)
  assert.match(page, /Leave a review/)
  const panel = readSource('src/features/listings/ui/components/ListingOffcanvas.tsx')
  assert.match(panel, /<ReviewDialog/)
  assert.match(panel, /donorReviewTargets\(/)
})
