import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

// R3A-05: donor and collector both see how and when an item was handed over.
let response
const load = createLoader({ '@/shared/lib/analytics/posthogAnalytics': { beginInvestorAction: () => () => {} }, '@/shared/lib/api/client': { apiRequest: async () => response } })
const custody = () => load('src/shared/utils/handoffCustody.ts')
const listings = () => load('src/features/listings/api/listingsApi.ts')
const items = () => load('src/features/items/api/itemsApi.ts')
const requests = () => load('src/features/listings/ui/listingRequests.ts')

const COMPLETED_AT = '2026-12-06T06:26:00.000Z'
const line = (fields) => custody().custodyLine(fields)

test('custody line says who, how and when, e.g. "Collected by QA · by QR code · 6 Dec 06:26 GMT"', () => {
  assert.equal(line({ who: 'QA', method: 'qr', completedAt: COMPLETED_AT }), 'Collected by QA · by QR code · 6 Dec 06:26 GMT')
  assert.equal(line({ who: 'QA', method: 'code', completedAt: COMPLETED_AT }), 'Collected by QA · by typed code · 6 Dec 06:26 GMT')
  assert.equal(line({ who: 'QA', method: 'manual', completedAt: COMPLETED_AT }), 'Collected by QA · by manual confirm · 6 Dec 06:26 GMT')
  assert.equal(line({ who: 'you', method: 'manual', completedAt: COMPLETED_AT }), 'Collected by you · by manual confirm · 6 Dec 06:26 GMT')
})

// Custody times are UK time with the zone named (GMT in winter, BST in summer),
// whatever zone the viewer is in. test:custody runs with TZ=America/New_York.
test('the suite runs in a non-UK time zone, so the UK-time cases below mean something', () => {
  assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, 'America/New_York')
})

test('custody times are UK time with the zone named, for a viewer in New York', () => {
  const at = (completedAt) => custody().custodyLine({ who: 'QA', method: null, completedAt })
  assert.equal(at('2026-12-06T06:26:00.000Z'), 'Collected by QA · 6 Dec 06:26 GMT')
  assert.equal(at('2026-07-15T13:05:00.000Z'), 'Collected by QA · 15 Jul 14:05 BST')
})

test('custody times near midnight show the UK date, not the viewer\'s date', () => {
  const at = (completedAt) => custody().custodyLine({ who: 'QA', method: null, completedAt })
  // New York is still on 14 Jul (19:30) and 6 Dec (22:30).
  assert.equal(at('2026-07-14T23:30:00.000Z'), 'Collected by QA · 15 Jul 00:30 BST')
  assert.equal(at('2026-12-07T03:30:00.000Z'), 'Collected by QA · 7 Dec 03:30 GMT')
})

// UK clocks change on 29 Mar 2026 (01:00 GMT -> 02:00 BST) and 25 Oct 2026
// (02:00 BST -> 01:00 GMT). New York changes on other dates, so these cases
// only pass if the UK rules are used.
test('custody times switch from GMT to BST when UK clocks go forward', () => {
  const time = (completedAt) => custody().formatHandoffTime(completedAt)
  assert.equal(time('2026-03-29T00:59:00Z'), '29 Mar 00:59 GMT')
  assert.equal(time('2026-03-29T01:00:00Z'), '29 Mar 02:00 BST')
  assert.equal(line({ who: 'QA', method: null, completedAt: '2026-03-29T01:00:00Z' }), 'Collected by QA · 29 Mar 02:00 BST')
})

test('the repeated hour when UK clocks go back is told apart by its zone', () => {
  const time = (completedAt) => custody().formatHandoffTime(completedAt)
  assert.equal(time('2026-10-25T00:30:00Z'), '25 Oct 01:30 BST')
  assert.equal(time('2026-10-25T01:30:00Z'), '25 Oct 01:30 GMT')
  assert.equal(line({ who: 'QA', method: null, completedAt: '2026-10-25T01:30:00Z' }), 'Collected by QA · 25 Oct 01:30 GMT')
})

test('custody line hides the method when the API does not send one, and the time when it is unusable', () => {
  assert.equal(line({ who: 'QA', method: null, completedAt: COMPLETED_AT }), 'Collected by QA · 6 Dec 06:26 GMT')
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
