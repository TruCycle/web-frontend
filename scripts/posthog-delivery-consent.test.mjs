import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader } from './ts-module-loader.mjs'

function fixture() {
  const load = createLoader()
  const { guardPostHogDelivery } = load('src/shared/lib/analytics/posthogDeliveryConsent.ts')
  let accepted = true
  const sent = []
  const client = { _send_request(request) { sent.push({ receiver: this, request }) } }
  const guard = guardPostHogDelivery(client, () => accepted)
  return { client, guard, sent, reject() { accepted = false; guard.revoke() }, accept() { accepted = true } }
}

test('accepted captures can send individually, batched, retried and on unload', () => {
  const f = fixture()
  for (const transport of ['fetch', 'sendBeacon']) {
    const event = f.guard.allow({ event: '$pageview' })
    f.client._send_request({ data: event, transport })
    f.client._send_request({ data: [event], transport })
  }
  assert.equal(f.sent.length, 4)
  assert.ok(f.sent.every(call => call.receiver === f.client))
})

test('withdrawal suppresses previously captured batches, retries and unload sends', () => {
  const f = fixture()
  const event = f.guard.allow({ event: '$pageview' })
  f.reject()
  for (const transport of ['fetch', 'sendBeacon']) {
    f.client._send_request({ data: event, transport })
    f.client._send_request({ data: [event], transport })
  }
  assert.equal(f.sent.length, 0)
})

test('reacceptance cannot resurrect old events or a batch mixing old and new events', () => {
  const f = fixture()
  const old = f.guard.allow({ event: '$pageview', properties: { page_path: '/old' } })
  f.reject(); f.accept()
  const fresh = f.guard.allow({ event: '$pageview', properties: { page_path: '/new' } })
  f.client._send_request({ data: [old, fresh] })
  f.client._send_request({ data: old })
  assert.equal(f.sent.length, 0)
  f.client._send_request({ data: fresh })
  assert.equal(f.sent.length, 1)
})

test('send checks the current consent even without a change notification', () => {
  let accepted = true
  const load = createLoader()
  const { guardPostHogDelivery } = load('src/shared/lib/analytics/posthogDeliveryConsent.ts')
  const sent = []
  const client = { _send_request(request) { sent.push(request) } }
  const guard = guardPostHogDelivery(client, () => accepted)
  const event = guard.allow({ event: '$pageview' })
  accepted = false
  client._send_request({ data: event })
  assert.equal(sent.length, 0)
})

test('unknown payloads and incompatible SDKs fail closed', () => {
  const f = fixture()
  for (const data of [undefined, null, '', {}, [], [{ event: '$pageview' }]]) f.client._send_request({ data })
  assert.equal(f.sent.length, 0)
  const load = createLoader()
  const { guardPostHogDelivery } = load('src/shared/lib/analytics/posthogDeliveryConsent.ts')
  assert.equal(guardPostHogDelivery({}, () => true), null)
})
