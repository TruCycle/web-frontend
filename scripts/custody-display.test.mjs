import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

// R3A-05: donor and collector both see how and when an item was handed over.
let response
const load = createLoader({ '@/shared/lib/api/client': { apiRequest: async () => response } })
const custody = () => load('src/shared/utils/handoffCustody.ts')
const listings = () => load('src/features/listings/api/listingsApi.ts')
const items = () => load('src/features/items/api/itemsApi.ts')
const requests = () => load('src/features/listings/ui/listingRequests.ts')

const COMPLETED_AT = '2026-12-06T06:26:00.000Z'
const line = (fields) => custody().custodyLine({ timeZone: 'UTC', ...fields })

test('custody line says who, how and when, e.g. "Collected by QA · by QR code · 6 Dec 06:26"', () => {
  assert.equal(line({ who: 'QA', method: 'qr', completedAt: COMPLETED_AT }), 'Collected by QA · by QR code · 6 Dec 06:26')
  assert.equal(line({ who: 'QA', method: 'code', completedAt: COMPLETED_AT }), 'Collected by QA · by typed code · 6 Dec 06:26')
  assert.equal(line({ who: 'QA', method: 'manual', completedAt: COMPLETED_AT }), 'Collected by QA · by manual confirm · 6 Dec 06:26')
  assert.equal(line({ who: 'you', method: 'manual', completedAt: COMPLETED_AT }), 'Collected by you · by manual confirm · 6 Dec 06:26')
})

test('custody line hides the method when the API does not send one, and the time when it is unusable', () => {
  assert.equal(line({ who: 'QA', method: null, completedAt: COMPLETED_AT }), 'Collected by QA · 6 Dec 06:26')
  assert.equal(line({ who: 'QA', method: 'qr', completedAt: null }), 'Collected by QA · by QR code')
  assert.equal(line({ who: 'QA', method: 'qr', completedAt: 'not a date' }), 'Collected by QA · by QR code')
  assert.equal(custody().readHandoffMethod('teleport'), null)
  assert.equal(custody().readHandoffMethod(undefined), null)
  assert.equal(custody().readHandoffMethod('QR'), 'qr')
})

test('donor listings read handoff_method from claim and claims[], and tolerate it being absent', async () => {
  const done = { id: 'd', status: 'complete', approved_at: null, completed_at: COMPLETED_AT, handoff_method: 'manual', collector: { id: 'c', name: 'QA', profile_image: null } }
  const old = { id: 'o', status: 'complete', approved_at: null, completed_at: COMPLETED_AT, collector: { id: 'c2', name: 'Pat', profile_image: null } }
  response = { data: { items: [{ id: 'item-1', title: 'Lamp', status: 'complete', claim: done, claims: [done, old] }], pagination: { page: 1, limit: 20, total: 1, total_pages: 1 } } }

  const [item] = (await listings().fetchDonorListings()).items
  const byId = Object.fromEntries([...item.claims].map((claim) => [claim.id, claim]))

  assert.equal(byId.d.handoffMethod, 'manual')
  assert.equal(byId.o.handoffMethod, null)
})

test('collected items read claim_handoff_method, and tolerate it being absent', async () => {
  const entry = (id, extra) => ({ claim_id: id, claim_status: 'complete', claim_completed_at: COMPLETED_AT, item: { id: `item-${id}`, title: 'Lamp' }, ...extra })
  response = { data: { items: [entry('a', { claim_handoff_method: 'qr' }), entry('b', {})], pagination: { page: 1, limit: 6, total: 2, total_pages: 1 } } }

  const result = await items().fetchCollectedItems()

  assert.deepEqual([...result.items].map((item) => item.claimHandoffMethod), ['qr', null])
})

test('the donor request panel shows Completed, not Approved, once the item is handed over', () => {
  const status = requests().requestPanelStatus
  assert.equal(status('complete'), 'Completed')
  assert.equal(status('completed'), 'Completed')
  assert.equal(status('approved'), 'Approved')
  assert.equal(status('pending_approval'), 'Pending')
  assert.equal(status('pending'), 'Pending')
})

test('both views render the custody line, with only the collector display name', () => {
  const panel = readSource('src/features/listings/ui/components/ListingOffcanvas.tsx')
  assert.match(panel, /requestPanelStatus\(claim\.status\)/)
  assert.match(panel, /custodyLine\(\{[^}]*who: name[^}]*method: claim\.handoffMethod[^}]*completedAt: claim\.completedAt/s)
  assert.match(panel, /\{request\.custody \?/)

  const collected = readSource('src/features/collected/ui/CollectedItemsPage.tsx')
  assert.match(collected, /custodyLine\(\{[^}]*who: 'you'[^}]*method: item\.claimHandoffMethod[^}]*completedAt: item\.claimCompletedAt/s)
  assert.match(collected, /detail=\{/)
})
