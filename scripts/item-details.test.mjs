import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

let response
const load = createLoader({ '@/shared/lib/analytics/posthogAnalytics': { beginInvestorAction: () => () => {} }, '@/shared/lib/api/client': { apiRequest: async () => response } })
const api = () => load('src/features/items/api/itemsApi.ts')
const itemId = '00000000-0000-4000-8000-000000000001'
const item = (fields = {}) => ({ id: itemId, title: 'Chair', status: 'active', location: { precision: 'approximate', postcode: 'E16 2RD' }, ...fields })

test('item page keeps the donor description from the live item response', async () => {
  response = { data: item({ description: '  Solid oak, one scuffed leg.  ' }) }
  assert.equal((await api().fetchPublicItem(itemId)).description, 'Solid oak, one scuffed leg.')
})

test('missing or blank description decodes to null so the block is hidden', async () => {
  for (const description of [undefined, null, '', '   ', 42]) {
    response = { data: item({ description }) }
    assert.equal((await api().fetchPublicItem(itemId)).description, null)
  }
  response = { data: { items: [item()] } }
  assert.equal((await api().fetchBrowseItems())[0].description, null)
})

test('description and status render in their own blocks on item details', () => {
  const page = readSource('src/features/items/ui/PublicItemPage.tsx')
  assert.match(page, /item\.description \?/)
  assert.doesNotMatch(page, /<dt>Status<\/dt>/)
  const dialog = readSource('src/shared/ui/modal/ItemDetailsDialog.tsx')
  assert.match(dialog, /item\.description\?\.trim\(\) \?/)
  assert.doesNotMatch(dialog, /absolute left-3 top-3[^>]*>\s*\{item\.status\}/)
  const listing = readSource('src/features/listings/ui/components/ListingOffcanvas.tsx')
  assert.doesNotMatch(listing, /item\.description \?\? item\.meta/)
})

test('list projections that include a description keep it (backend B2), others stay null', async () => {
  response = { data: { items: [item({ description: ' Fits a double bed. ' }), item({ id: 'other' })] } }
  const values = await api().fetchBrowseItems()
  assert.equal(values[0].description, 'Fits a double bed.')
  assert.equal(values[1].description, null)
})

test('the browse details panel shows the description when the list item has one', () => {
  assert.match(readSource('src/features/browse/ui/PublicBrowsePage.tsx'), /selectedItem\.description \?/)
})
