// R3A-03: after "Type the code instead" in the collector's Scan dialog, focus
// must move to the 6-character code field, so Enter does not reopen the camera.
// Renders the real app with Vite and Chromium at phone size (390x664, the QA
// device). Only the local dev server is reachable; /api/ answers come from the
// local fixtures below (a signed-in collector with one approved exchange claim).
// getUserMedia is replaced by a counter, so no camera is ever used.
import assert from 'node:assert/strict'
import { createServer as createNetServer } from 'node:net'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
let server
let browser
let origin

const userId = '00000000-0000-4000-8000-0000000000c1'
const itemId = '00000000-0000-4000-8000-0000000000a1'
const user = { id: userId, email: 'collector@example.test', firstName: 'Quinn', lastName: 'Collector', roles: ['customer'] }
const session = {
  version: 1,
  user,
  persistMode: 'local',
  tokens: {
    accessToken: 'test-access-token',
    refreshToken: 'test-refresh-token',
    accessTokenExpiry: '2099-01-01T00:00:00.000Z',
    refreshTokenExpiry: '2099-01-01T00:00:00.000Z',
  },
}
const collected = {
  items: [{
    claim_id: '00000000-0000-4000-8000-0000000000b1',
    claim_status: 'approved',
    claim_created_at: '2026-12-06T06:20:00.000Z',
    claim_approved_at: '2026-12-06T06:25:00.000Z',
    item: {
      id: itemId,
      title: 'QA TEST chair',
      category: 'Furniture',
      condition: 'Good',
      status: 'claimed',
      pickup_option: 'exchange',
      images: [],
      owner: { id: '00000000-0000-4000-8000-0000000000d1', name: 'Dana' },
      location: { precision: 'approximate', postcode: 'IG11 7FR' },
    },
  }],
  pagination: { page: 1, limit: 6, total: 1, total_pages: 1 },
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createNetServer().once('error', reject).listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

before(async () => {
  process.env.VITE_HANDOFF_V2 = 'true'
  process.env.VITE_API_BASE_URL = '/api'
  const port = await freePort()
  server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port, strictPort: true } })
  await server.listen()
  origin = `http://127.0.0.1:${port}`
  browser = await chromium.launch()
})

after(async () => {
  await browser?.close()
  await server?.close()
})

async function openCollected(viewport, { complete } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await context.addInitScript(({ key, value }) => {
    window.localStorage.setItem(key, value)
    window.__cameraRequests = 0
    const fail = () => { window.__cameraRequests += 1; return Promise.reject(new DOMException('No camera in tests', 'NotFoundError')) }
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = fail
    else Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: fail }, configurable: true })
  }, { key: 'tc-auth-session-v1', value: JSON.stringify(session) })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: body }) })
    if (url.pathname === '/api/items/me/collected') return json(collected)
    if (url.pathname === '/api/auth/me') return json({ user })
    if (url.pathname === '/api/handoff/complete' && complete) return route.fulfill(complete)
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' })
  })
  const page = await context.newPage()
  await page.goto(`${origin}/collected`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Scan to collect' }).waitFor({ state: 'visible', timeout: 60_000 })
  return { context, page }
}

const activeLabel = (page) => page.evaluate(() => {
  const active = document.activeElement
  if (!active || active === document.body) return null
  const label = active.id ? document.querySelector(`label[for="${CSS.escape(active.id)}"]`)?.textContent?.trim() : null
  return label || active.getAttribute('aria-label') || active.textContent?.trim() || active.tagName
})

// Tab until the control with this name has focus, then press Enter (keyboard only).
async function activateByKeyboard(page, name) {
  for (let step = 0; step < 40; step += 1) {
    if (await activeLabel(page) === name) {
      await page.keyboard.press('Enter')
      return
    }
    await page.keyboard.press('Tab')
  }
  assert.fail(`"${name}" was not reached with Tab`)
}

for (const viewport of [{ width: 390, height: 664 }, { width: 412, height: 915 }]) {
  const size = `${viewport.width}x${viewport.height}`

  test(`${size}: "Type the code instead" moves focus to the 6-character code field`, async () => {
    const { context, page } = await openCollected(viewport)
    try {
      await page.getByRole('button', { name: 'Scan to collect' }).focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog', { name: 'Scan to collect' })
      await dialog.waitFor({ state: 'visible' })
      await activateByKeyboard(page, 'Type the code instead')
      const field = dialog.getByRole('textbox', { name: '6-character code' })
      await field.waitFor({ state: 'visible' })
      assert.equal(await activeLabel(page), '6-character code', 'focus after "Type the code instead"')
      assert.equal(await field.evaluate((node) => node === document.activeElement), true)
    } finally {
      await context.close()
    }
  })

  test(`${size}: Enter after "Type the code instead" does not reopen the camera`, async () => {
    const { context, page } = await openCollected(viewport)
    try {
      await page.getByRole('button', { name: 'Scan to collect' }).focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog', { name: 'Scan to collect' })
      await dialog.waitFor({ state: 'visible' })
      await activateByKeyboard(page, 'Type the code instead')
      await dialog.getByRole('textbox', { name: '6-character code' }).waitFor({ state: 'visible' })
      await page.keyboard.press('Enter')
      await page.waitForTimeout(300)
      assert.equal(await page.evaluate(() => window.__cameraRequests), 0, 'camera requested after Enter')
      assert.equal(await dialog.getByRole('textbox', { name: '6-character code' }).isVisible(), true, 'code field still shown')
      assert.equal(await dialog.getByRole('button', { name: 'Collect item' }).isDisabled(), true, 'an empty code is not submitted')
    } finally {
      await context.close()
    }
  })
}

// Review follow-up: a failed submit disables the field while it is sent, so
// focus fell to the page. After the failure, focus must be back in the code
// field and the failure message must stay announced (an alert, and the field's
// description). A successful submit is unchanged.
// Bodies match the backend handoff error envelope ({ status, code, message, data }).
// A mistyped code is 404 NOT_FOUND; 410 EXPIRED_OR_USED is an expired or used code.
// A 5xx carries no code: the backend's global filter sends its generic envelope.
// Each case expects its own collector title (src/features/handoff/lib/handoffCopy.ts).
const handoffFailure = (status, code, message) => ({ status, contentType: 'application/json', body: JSON.stringify({ status: 'error', code, message, data: null }) })
const failures = [
  { name: 'mistyped code', title: 'We couldn’t find this handoff', complete: handoffFailure(404, 'NOT_FOUND', 'No active handoff matches this code') },
  { name: 'expired or used code', title: 'This code has expired or was already used', complete: handoffFailure(410, 'EXPIRED_OR_USED', 'This handoff code has expired or was already used') },
  { name: 'server error', title: 'Something went wrong', complete: { status: 500, contentType: 'application/json', body: JSON.stringify({ status: 'error', message: 'An unexpected error occurred', data: null }) } },
]

async function submitCode(page) {
  await page.getByRole('button', { name: 'Scan to collect' }).focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Scan to collect' })
  await dialog.waitFor({ state: 'visible' })
  await activateByKeyboard(page, 'Type the code instead')
  const field = dialog.getByRole('textbox', { name: '6-character code' })
  await field.waitFor({ state: 'visible' })
  await page.keyboard.type('ABC234')
  await page.keyboard.press('Enter')
  return { dialog, field }
}

const describedBy = (field) => field.evaluate((node) => (node.getAttribute('aria-describedby') ?? '')
  .split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent?.trim() ?? '').join(' '))

for (const viewport of [{ width: 390, height: 664 }, { width: 412, height: 915 }]) {
  const size = `${viewport.width}x${viewport.height}`
  for (const { name, title: expectedTitle, complete } of failures) {
    test(`${size}: after a failed submit (${name}) focus returns to the code field`, async () => {
      const { context, page } = await openCollected(viewport, { complete })
      try {
        const { dialog, field } = await submitCode(page)
        const alert = dialog.getByRole('alert')
        await alert.waitFor({ state: 'visible' })
        // Focus moves back in an effect after the alert renders. Wait for it (up to
        // 2 s), then let the assertions below report what is wrong if it never does.
        await page.waitForFunction((node) => !node.disabled && node === document.activeElement, await field.elementHandle(), { timeout: 2_000 })
          .catch((error) => { if (error.name !== 'TimeoutError') throw error })
        const title = (await alert.locator('p').first().textContent()).trim()
        assert.equal(title, expectedTitle, `failure title (${name})`)
        assert.equal(await field.isEnabled(), true, 'code field enabled again')
        assert.equal(await activeLabel(page), '6-character code', `focus after a failed submit (${name})`)
        assert.equal(await field.evaluate((node) => node === document.activeElement), true)
        assert.equal(await field.inputValue(), 'ABC234', 'typed code kept')
        assert.match(await describedBy(field), new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'failure is part of the field description')
      } finally {
        await context.close()
      }
    })
  }

  test(`${size}: a successful submit still completes the handoff`, async () => {
    const completion = { status: 'completed', item_id: itemId, claim_id: collected.items[0].claim_id, completed_at: '2026-12-07T10:00:00.000Z', method: 'code' }
    const complete = { status: 200, contentType: 'application/json', body: JSON.stringify({ data: completion }) }
    const { context, page } = await openCollected(viewport, { complete })
    try {
      const { dialog } = await submitCode(page)
      await dialog.getByRole('textbox', { name: '6-character code' }).waitFor({ state: 'detached', timeout: 10_000 })
      assert.equal(await dialog.getByRole('alert').count(), 0, 'no failure shown')
    } finally {
      await context.close()
    }
  })
}
