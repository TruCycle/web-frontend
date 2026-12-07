// R3A-06: in the List an Item form, Item Name, Description and the pickup
// Address line were named only by their placeholder. Renders the real app with
// Vite and Playwright Chromium at the QA phone size (390x664). Only the local
// dev server is reachable; /api/ answers come from the local fixtures below (a
// signed-in donor with no listings). Nothing is submitted.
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

const userId = '00000000-0000-4000-8000-0000000000d1'
const user = { id: userId, email: 'donor@example.test', firstName: 'Dana', lastName: 'Donor', postcode: 'IG11 7FR', roles: ['customer'] }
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

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createNetServer().once('error', reject).listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

before(async () => {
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

async function openListAnItem() {
  const context = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 1 })
  await context.addInitScript(({ key, value }) => { window.localStorage.setItem(key, value) }, {
    key: 'tc-auth-session-v1',
    value: JSON.stringify(session),
  })
  const writes = []
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    if (route.request().method() !== 'GET') writes.push(`${route.request().method()} ${url.pathname}`)
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: body }) })
    if (url.pathname === '/api/items/me/listed') return json({ items: [], pagination: { page: 1, limit: 6, total: 0, total_pages: 1 } })
    if (url.pathname === '/api/auth/me') return json({ user })
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' })
  })
  const page = await context.newPage()
  await page.goto(`${origin}/listings`, { waitUntil: 'domcontentloaded' })
  const open = page.getByRole('button', { name: 'List New Item' }).first()
  await open.waitFor({ state: 'visible', timeout: 60_000 })
  await open.click()
  const dialog = page.getByRole('dialog', { name: 'List an Item' })
  await dialog.waitFor({ state: 'visible' })
  return { context, dialog, writes }
}

test('390x664: Item Name, Description and Address each have an accessible name', async () => {
  const { context, dialog, writes } = await openListAnItem()
  try {
    const fields = {
      'Item name': dialog.getByLabel('Item name'),
      Description: dialog.getByLabel('Description'),
      Address: dialog.getByLabel('Address'),
    }
    for (const [name, field] of Object.entries(fields)) {
      assert.equal(await field.count(), 1, `getByLabel for ${name} should find exactly one field`)
    }
    assert.equal(await fields['Item name'].getAttribute('placeholder'), 'e.g., iPhone 12Pro - 128GB')
    assert.equal(await fields.Description.evaluate((node) => node.tagName), 'TEXTAREA')
    assert.equal(await fields.Address.getAttribute('placeholder'), 'e.g., 50 Abbey Road')
    assert.deepEqual(writes, [], 'opening the form sends nothing')
  } finally {
    await context.close()
  }
})

test('390x664: the names come from the visible labels, not the placeholders', async () => {
  const { context, dialog } = await openListAnItem()
  try {
    for (const name of ['Item Name', 'Description (optional)', 'Pickup Address Line']) {
      const field = dialog.getByRole('textbox', { name, exact: true })
      assert.equal(await field.count(), 1, `no textbox named "${name}"`)
      await field.fill(`typed into ${name}`)
      assert.equal(await field.inputValue(), `typed into ${name}`)
    }
    // Still placeholders as hints, unchanged.
    assert.equal(await dialog.getByRole('textbox', { name: 'e.g., iPhone 12Pro - 128GB', exact: true }).count(), 0)
  } finally {
    await context.close()
  }
})
