import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader } from './ts-module-loader.mjs'

const { sanitizeInvestorEvent: event, sanitizeInvestorIdentity: identity, investorEventNames: names } =
  createLoader()('src/shared/lib/analytics/investorEvents.ts')
const id = '00000000-0000-4000-8000-000000000001'
const fixtures = {
  user_signed_up: { method: 'email' }, email_verified: {}, user_logged_in: { method: 'google' }, user_logged_out: {},
  spot_photo_analysed: { outcome: 'success', ai_category: 'furniture', duration_ms: 23 },
  found_item_posted: { category: 'furniture', weight_kg: null, is_fly_tipped: false, postcode_district: 'SW1A', ai_suggested_category: null, ai_category_kept: null },
  found_item_claimed: { item_id: id, has_message: true }, found_item_claim_cancelled: { item_id: id, has_message: null },
  found_item_status_changed: { item_id: id, status: 'picked_up', category: 'books', weight_kg: 2 },
  item_rescued: { item_id: id, source: 'listing', category: 'furniture', weight_kg: null, via_shop: true },
  listing_claim_requested: { item_id: id }, listing_claim_approved: { claim_id: id },
  partner_upgraded: { postcode_district: 'SW1A' }, partner_shop_created: { postcode_district: null },
  partner_dropoff_confirmed: { item_id: id }, partner_pickup_completed: { item_id: id },
}

test('the approved catalogue contains exactly sixteen distinct events', () => {
  assert.deepEqual([...names].sort(), Object.keys(fixtures).sort())
})
for (const [name, properties] of Object.entries(fixtures)) test(`${name} strips API/PII fields and retains approved properties`, () => {
  const hostile = { ...properties, email: 'synthetic@example.test', name: 'Synthetic person', address: 'Synthetic private address', latitude: 51.5, longitude: -.1,
    token: 'synthetic-private-token', environment: 'forged', $set: { email: 'synthetic@example.test' }, details: { postcode: 'SW1A 1AA' } }
  const result = event(name, hostile)
  assert.equal(result?.name, name)
  assert.equal(JSON.stringify(result.properties), JSON.stringify(properties))
  hostile.email = 'changed@example.test'
  assert.doesNotMatch(JSON.stringify(result), /example\.test|private|forged|latitude|longitude|SW1A 1AA/)
})
test('unknown events, arbitrary identifiers and invalid scalar values fail closed', () => {
  for (const name of ['arbitrary', '__proto__', 'constructor', '$identify']) assert.equal(event(name, {}), null)
  for (const item_id of ['synthetic@example.test', 'SW1A 1AA', '51.5,-0.1', `${id}?token=private`]) assert.equal(event('listing_claim_requested', { item_id }), null)
  for (const duration_ms of [-1, NaN, Infinity, '12', {}]) assert.equal(event('spot_photo_analysed', {outcome:'success',duration_ms}), null)
  assert.equal(event('user_logged_in', {method:'synthetic@example.test'}), null)
  assert.equal(event('email_verified', null), null)
})
test('district and category normalisation never forwards free text or full postcodes', () => {
  const result=event('found_item_posted', {...fixtures.found_item_posted, category:'Synthetic person at private address', postcode_district:'SW1A 1AA', ai_suggested_category:'Tech Shelf'})
  assert.equal(result.properties.category,null)
  assert.equal(result.properties.postcode_district,'SW1A')
  assert.equal(result.properties.ai_suggested_category,'electronics')
  assert.equal(event('partner_upgraded',{postcode_district:'synthetic@example.test'}).properties.postcode_district,null)
})
test('unknown weights stay null and real zero remains zero', () => {
  assert.equal(event('item_rescued',fixtures.item_rescued).properties.weight_kg,null)
  assert.equal(event('item_rescued',{...fixtures.item_rescued,weight_kg:0}).properties.weight_kg,0)
})
test('identity uses UUID and only approved person properties, copied independently', () => {
  const source={id,roles:['partner','partner','admin','synthetic@example.test'],postcode:'SW1A 1AA',email:'synthetic@example.test',firstName:'Synthetic',lastName:'Tester'}
  const result=identity(source)
  assert.equal(JSON.stringify(result),JSON.stringify({id,properties:{roles:['admin','partner'],is_partner:true,postcode_district:'SW1A'}}))
  source.roles.push('finance')
  assert.equal(result.properties.roles.includes('finance'),false)
  assert.equal(identity({...source,id:'synthetic@example.test'}),null)
})
test('throwing DTO getters cannot break the app or produce a partial payload', () => {
  assert.equal(event('user_logged_in',{get method(){throw Error('synthetic')}}),null)
  assert.equal(identity({get id(){throw Error('synthetic')}}),null)
})
