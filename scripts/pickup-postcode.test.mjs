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
  assert.match(dialog, /planPickupLocation\(/)
  assert.match(dialog, /if \(plan\.field === 'postcode'\) setPostcodeError\(plan\.message\)/)
  assert.match(dialog, /if \(saved\.kind === 'field-error'\) \{\s*setPostcodeError\(saved\.message\)/)
  assert.match(dialog, /aria-describedby=\{postcodeError \? /)
})

test('partner shop search uses a postcode saved in this dialog', () => {
  assert.match(readSource('src/shared/ui/modal/ListItemDialog.tsx'), /fetchNearbyShops\(savedPostcode \?\? /)
})

const pickup = () => load('src/shared/lib/profile/pickupListing.ts')
const myAddress = (fields = {}) => ({ locationType: 'address', postcodeInput: 'e16 2rd', profilePostcode: 'SW1A 1AA',
  addressLine: ' 1 Dock Road ', shop: null, ...fields })

test('My Address lists with the typed postcode, not the profile one', () => {
  const plan = pickup().planPickupLocation(myAddress())
  assert.equal(plan.ok, true)
  assert.deepEqual({ ...plan.location }, { address_line: '1 Dock Road', postcode: 'E16 2RD', pickup_option: 'exchange', dropoff_location_id: undefined })
  assert.equal(plan.postcodeToSave, 'E16 2RD')
})

test('an untouched field uses the profile postcode and needs no save', () => {
  const plan = pickup().planPickupLocation(myAddress({ postcodeInput: null }))
  assert.equal(plan.location.postcode, 'SW1A 1AA')
  assert.equal(plan.postcodeToSave, null)
})

test('an invalid typed postcode is a field error and is never listed', () => {
  const plan = pickup().planPickupLocation(myAddress({ postcodeInput: 'E16' }))
  assert.deepEqual({ ...plan }, { ok: false, field: 'postcode', message: 'Enter a valid UK postcode' })
  assert.equal(pickup().planPickupLocation(myAddress({ addressLine: '  ' })).field, 'form')
})

test('partner shop listings use the shop location and never save a postcode', () => {
  const plan = pickup().planPickupLocation(myAddress({ locationType: 'shop', shop: { id: 'shop-1', address: '1 High St', postcode: 'AB12 3CD' } }))
  assert.deepEqual({ ...plan.location }, { address_line: '1 High St', postcode: 'AB12 3CD', pickup_option: 'donate', dropoff_location_id: 'shop-1' })
  assert.equal(plan.postcodeToSave, null)
})

test('a saved postcode refreshes the signed-in user so other screens see it', async () => {
  const calls = []
  const result = await pickup().savePickupPostcode('E16 2RD', {
    save: async (value) => { calls.push('save:' + value); return value },
    refreshUser: async () => { calls.push('refresh') },
  })
  assert.deepEqual({ ...result }, { kind: 'saved', postcode: 'E16 2RD' })
  assert.deepEqual(calls, ['save:E16 2RD', 'refresh'])
})

test('a rejected postcode is a field error; other save failures do not block or refresh', async () => {
  const { ApiError } = load('src/shared/types/network.ts')
  let refreshed = 0
  const refreshUser = async () => { refreshed += 1 }
  const rejected = await pickup().savePickupPostcode('E16 2RD', { save: async () => { throw new ApiError('Enter a valid UK postcode', 400) }, refreshUser })
  assert.deepEqual({ ...rejected }, { kind: 'field-error', message: 'Enter a valid UK postcode' })
  const failed = await pickup().savePickupPostcode('E16 2RD', { save: async () => { throw new Error('offline') }, refreshUser })
  assert.deepEqual({ ...failed }, { kind: 'not-saved' })
  assert.equal(refreshed, 0)
  const refreshFails = await pickup().savePickupPostcode('E16 2RD', { save: async (v) => v, refreshUser: async () => { throw new Error('offline') } })
  assert.equal(refreshFails.kind, 'saved')
})

test('the dialog builds the create payload from the plan and refreshes the session user', () => {
  const dialog = readSource('src/shared/ui/modal/ListItemDialog.tsx')
  // The plan's location is the last thing spread into the payload, so nothing overrides its postcode.
  assert.match(dialog, /\.\.\.plan\.location,\s*\};/)
  assert.doesNotMatch(dialog, /postcode: (resolvedPostcode|profilePostcode)|address_line: resolvedAddressLine/)
  assert.match(dialog, /savePickupPostcode\(plan\.postcodeToSave, \{ save: saveProfilePostcode, refreshUser \}\)/)
  assert.match(dialog, /const \{ user, refreshUser \} = useAuthSession\(\)/)
})
