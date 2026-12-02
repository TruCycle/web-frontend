import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

let requests = []
let response = { status: 'success', data: { postcode: 'SW1A 1AA' } }
const load = createLoader({
  '@/shared/lib/api/client': { apiRequest: async (...args) => { requests.push(args); if (response instanceof Error) throw response; return response } },
})
const profile = () => load('src/shared/lib/profile/profilePostcode.ts')

test('only a full UK postcode is accepted for My Address', () => {
  const { normalizePickupPostcode } = profile()
  assert.equal(normalizePickupPostcode(' sw1a1aa '), 'SW1A 1AA')
  for (const value of ['', 'SW1A', 'not a postcode', null]) assert.equal(normalizePickupPostcode(value), null)
})

test('saving sends only the postcode to the live profile endpoint', async () => {
  requests = []
  response = { status: 'success', data: { postcode: 'SW1A 1AA' } }
  assert.equal(await profile().saveProfilePostcode('sw1a 1aa'), 'SW1A 1AA')
  assert.equal(requests.length, 1)
  assert.equal(requests[0][0], '/users/me/profile')
  assert.equal(requests[0][1].method, 'PATCH')
  assert.deepEqual({ ...requests[0][1].body }, { postcode: 'SW1A 1AA' })
})

test('an invalid postcode is never sent', async () => {
  requests = []
  await assert.rejects(profile().saveProfilePostcode('SW1A'))
  assert.equal(requests.length, 0)
})

test('a postcode equal to the profile one needs no save', () => {
  const { needsProfilePostcodeSave } = profile()
  assert.equal(needsProfilePostcodeSave('SW1A 1AA', 'sw1a1aa'), false)
  assert.equal(needsProfilePostcodeSave('SW1A 1AA', null), true)
  assert.equal(needsProfilePostcodeSave('SW1A 1AA', 'E16 2RD'), true)
})

test('My Address asks for the postcode with a plain label and lists with the typed value', () => {
  const dialog = readSource('src/shared/ui/modal/ListItemDialog.tsx')
  assert.match(dialog, />Your postcode</)
  assert.doesNotMatch(dialog, />Your profile postcode<|required for My Address|readOnly\s*\n[^\n]*\n\s*value=\{user\?\.postcode/)
  assert.match(dialog, /saveProfilePostcode/)
})

test('a postcode the API rejects becomes the field error, other failures do not', () => {
  const { ApiError } = load('src/shared/types/network.ts')
  const { profilePostcodeFieldError, INVALID_POSTCODE_MESSAGE } = profile()
  assert.equal(INVALID_POSTCODE_MESSAGE, 'Enter a valid UK postcode')
  assert.equal(profilePostcodeFieldError(new ApiError('Enter a valid UK postcode', 400)), 'Enter a valid UK postcode')
  assert.equal(profilePostcodeFieldError(new ApiError('Server error', 500)), null)
  assert.equal(profilePostcodeFieldError(new Error('offline')), null)
})

test('the field error is shown on the Your postcode input', () => {
  const dialog = readSource('src/shared/ui/modal/ListItemDialog.tsx')
  assert.match(dialog, /INVALID_POSTCODE_MESSAGE/)
  assert.match(dialog, /profilePostcodeFieldError/)
  assert.match(dialog, /aria-describedby=\{postcodeError \? /)
})

test('partner shop search uses a postcode saved in this dialog', () => {
  assert.match(readSource('src/shared/ui/modal/ListItemDialog.tsx'), /fetchNearbyShops\(savedPostcode \?\? /)
})
