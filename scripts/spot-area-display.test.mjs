import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

const load = createLoader()
const location = () => load('src/features/found-items/lib/foundItemLocation.ts')
const lookup = () => load('src/features/found-items/lib/spotPostcodeLookup.ts')
const display = () => load('src/features/found-items/ui/components/foundItemDisplay.ts')

test('area label is the outward postcode plus a named area, never a full postcode', () => {
  const { formatOutwardArea } = location()
  assert.equal(formatOutwardArea('E16 2RD', 'Canning Town South'), 'E16 · Canning Town South')
  assert.equal(formatOutwardArea('e162rd', null), 'E16')
  assert.equal(formatOutwardArea('E16', '  '), 'E16')
  assert.equal(formatOutwardArea(null, 'Canning Town'), 'Canning Town')
  assert.equal(formatOutwardArea('not a postcode', undefined), '')
  assert.doesNotMatch(formatOutwardArea('SW1A 1AA', 'Westminster'), /1AA/)
})

test('a named area that looks like coordinates or a street address is dropped', () => {
  const { formatOutwardArea } = location()
  assert.equal(formatOutwardArea('E16 2RD', '51.50770, 0.06800'), 'E16')
  assert.equal(formatOutwardArea('E16 2RD', 'E16 2RD'), 'E16')
})

test('postcode lookup keeps the full postcode for posting and a ward/district area for display', () => {
  const { readPostcodeLookup } = lookup()
  assert.deepEqual({ ...readPostcodeLookup({ result: [{ postcode: 'e16 2rd', admin_ward: 'Royal Docks', admin_district: 'Newham' }] }) },
    { postcode: 'E16 2RD', area: 'Royal Docks' })
  assert.deepEqual({ ...readPostcodeLookup({ result: [{ postcode: 'E162RD', admin_district: 'Newham' }] }) }, { postcode: 'E16 2RD', area: 'Newham' })
  assert.deepEqual({ ...readPostcodeLookup({ result: [{ postcode: 'E162RD', admin_ward: 42 }] }) }, { postcode: 'E16 2RD', area: null })
  for (const payload of [null, {}, { result: null }, { result: [] }, { result: [{ postcode: 'nonsense' }] }]) {
    assert.equal(readPostcodeLookup(payload), null)
  }
})

test('owner location summary shows outward postcode and area only', () => {
  const summary = display().formatFoundItemLocationSummary({ location: { precision: 'exact', postcode: 'E16 2RD', address: '1 PRIVATE STREET',
    neighborhood: 'Canning Town', latitude: 51.5077, longitude: 0.068, approximateDistance: null } })
  assert.equal(summary, 'E16 · Canning Town')
})

test('spot confirm and My Posts never print coordinates or full postcodes', () => {
  const post = readSource('src/features/found-items/ui/PostFoundItemPage.tsx')
  assert.doesNotMatch(post, /(latitude|longitude)\.toFixed/)
  assert.doesNotMatch(post, /\{displayPostcode\}|`\$\{postcode\} · GPS locked`/)
  const myPosts = readSource('src/features/found-items/ui/MyFoundPostsPage.tsx')
  assert.doesNotMatch(myPosts, /\{item\.location\.postcode\}/)
  assert.match(myPosts, /formatOutwardArea/)
  const details = readSource('src/features/found-items/ui/components/FoundItemDetailsPanel.tsx')
  assert.doesNotMatch(details, /value=\{item\.location\.postcode/)
})

test('B2 my-posts shape (outward postcode, no pin) still shows the outward code', () => {
  const value = location().decodeFoundItemLocation({ precision: 'approximate', postcode: 'E16', latitude: null, longitude: null, address: null, neighborhood: null })
  assert.equal(location().formatOutwardArea(value.postcode, value.neighborhood), 'E16')
  assert.equal(display().formatFoundItemLocationSummary({ location: value }), 'Area E16 · map location unavailable')
})
