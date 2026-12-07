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

async function openCollected(viewport) {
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
