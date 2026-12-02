import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import test from 'node:test'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

// D1 stopgap: collection by QR fails for exchange (home pickup) items, so the
// handoff QR action and copy are hidden for them, while manual "Confirm
// collection" stays available. The repo has no DOM render harness, so the
// rendering decisions live in one pure module (tested directly below) and the
// pages are checked at source level to make sure they actually use it.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(path.join(root, 'package.json'))('typescript')
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8')

function load(relative) {
  const exports = {}
  vm.runInNewContext(ts.transpileModule(read(relative), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require(name) { throw Error('Unexpected import: ' + name) } })
  return exports
}

const {
  showsHandoffQr,
  shouldShowDonorListingQrAction,
  shouldShowCollectorQrPreview,
  canConfirmCollectionManually,
} = load('src/features/items/lib/handoffQr.ts')

const listing = (overrides) => ({
  pickupOption: 'exchange',
  status: 'Claimed',
  qrCode: 'https://example.test/qr.png',
  claimStatus: 'approved',
  claims: [{ status: 'approved' }],
  ...overrides,
})

const collected = (overrides) => ({
  claimStatus: 'approved',
  item: { pickupOption: 'exchange', qrCode: 'https://example.test/qr.png' },
  ...overrides,
})

test('exchange items never show the handoff QR', () => {
  for (const option of ['exchange', 'EXCHANGE', 'Exchange']) {
    assert.equal(showsHandoffQr(option), false)
  }
  assert.equal(showsHandoffQr('donate'), true)
})

test('donor listing: exchange with an approved claim and a QR does not show the QR action', () => {
  assert.equal(shouldShowDonorListingQrAction(listing()), false)
  assert.equal(shouldShowDonorListingQrAction(listing({ pickupOption: 'Exchange', claims: [], claimStatus: 'approved' })), false)
  assert.equal(shouldShowDonorListingQrAction(listing({ status: 'Completed' })), false)
})

test('donor listing: donation drop-off behaviour is unchanged', () => {
  assert.equal(shouldShowDonorListingQrAction(listing({ pickupOption: 'donate' })), true)
  assert.equal(shouldShowDonorListingQrAction(listing({ pickupOption: 'donor', status: 'Completed' })), true)
  assert.equal(shouldShowDonorListingQrAction(listing({ pickupOption: 'donate', status: 'Active' })), false)
  assert.equal(shouldShowDonorListingQrAction(listing({ pickupOption: 'donate', qrCode: null })), false)
})

test('collector: exchange items keep "Confirm collection" and get no QR preview', () => {
  assert.equal(canConfirmCollectionManually(collected()), true)
  assert.equal(shouldShowCollectorQrPreview(collected()), false)
  assert.equal(canConfirmCollectionManually(collected({ claimStatus: 'pending_approval' })), false)
})

test('collector: donation items keep the shop QR preview and no manual confirm', () => {
  const donation = collected({ item: { pickupOption: 'donate', qrCode: 'https://example.test/qr.png' } })
  assert.equal(shouldShowCollectorQrPreview(donation), true)
  assert.equal(canConfirmCollectionManually(donation), false)
  assert.equal(shouldShowCollectorQrPreview({ ...donation, item: { ...donation.item, qrCode: null } }), false)
})

test('pages use the shared handoff predicates', () => {
  const dashboard = read('src/features/home/ui/Dashboard.tsx')
  const listings = read('src/features/listings/ui/YourListingsPage.tsx')
  const collectedPage = read('src/features/collected/ui/CollectedItemsPage.tsx')
  const listItem = read('src/shared/ui/modal/ListItemDialog.tsx')

  assert.match(dashboard, /showQrAction=\{shouldShowDonorListingQrAction\(item\)\}/)
  assert.match(listings, /showQrAction=\{shouldShowDonorListingQrAction\(item\)\}/)
  for (const source of [dashboard, listings]) {
    assert.match(source, /from '@\/features\/items\/lib\/handoffQr'/)
    assert.doesNotMatch(source, /=== 'exchange' && hasApprovedClaim/)
  }

  assert.match(collectedPage, /from '@\/features\/items\/lib\/handoffQr'/)
  assert.match(collectedPage, /\{canConfirmCollectionManually\(item\) \? \(/)
  assert.match(collectedPage, /\{shouldShowCollectorQrPreview\(item\) \? \(/)
  assert.match(collectedPage, /Confirm collection/)

  assert.match(listItem, /from '@\/features\/items\/lib\/handoffQr'/)
  // Both the QR card and the "Save QR Code" button sit behind the predicate.
  assert.equal(listItem.match(/showsHandoffQr\(createdPickupOption\) \? \(/g)?.length, 2)
  assert.match(listItem, /showsHandoffQr\(createdPickupOption\) \? \([\s\S]{0,400}Save QR Code/)
})

test('support FAQ no longer tells home-pickup users to use a QR flow', () => {
  const faq = fs.readFileSync(new URL('../src/features/support/ui/SupportFaqPage.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(faq, /use the provided QR flow at handoff/)
  assert.match(faq, /For home pickup, the collector taps Confirm collection/)
})
