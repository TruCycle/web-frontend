// R3A-04: on phones the donor's Item Details panel sat 40px off the left edge
// (x = -40, width = viewport), clipping the start of every line. Renders the
// real app with Vite and Playwright Chromium at the QA phone sizes (390x664,
// 412x915) and at desktop (1280x800). Only the local dev server is reachable;
// /api/ answers come from the local fixtures below (a signed-in donor with one
// active listing).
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
const user = { id: userId, email: 'donor@example.test', firstName: 'Dana', lastName: 'Donor', roles: ['customer'] }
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
const listed = {
  items: [{
    id: '00000000-0000-4000-8000-0000000000a1',
    title: 'QA TEST chair',
    description: 'Solid oak dining chair with one scuffed leg. Collect from the front porch any weekday evening.',
    category: 'Furniture',
    condition: 'Good',
    status: 'active',
    pickup_option: 'exchange',
    created_at: '2026-12-06T06:33:29.000Z',
    images: [],
    claims: [],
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

async function openItemDetails(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await context.addInitScript(({ key, value }) => { window.localStorage.setItem(key, value) }, {
    key: 'tc-auth-session-v1',
    value: JSON.stringify(session),
  })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: body }) })
    if (url.pathname === '/api/items/me/listed') return json(listed)
    if (url.pathname === '/api/auth/me') return json({ user })
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' })
  })
  const page = await context.newPage()
  await page.goto(`${origin}/listings`, { waitUntil: 'domcontentloaded' })
  const view = page.getByRole('button', { name: 'View', exact: true })
  await view.waitFor({ state: 'visible', timeout: 60_000 })
  await view.click()
  const panel = page.locator('aside').filter({ has: page.getByRole('heading', { name: 'Item Details' }) })
  await panel.waitFor({ state: 'visible' })
  return { context, page, panel }
}

const box = (panel) => panel.evaluate((node) => {
  const rect = node.getBoundingClientRect()
  return { left: rect.left, right: rect.right, width: rect.width, top: rect.top, viewport: document.documentElement.clientWidth }
})

for (const viewport of [{ width: 390, height: 664 }, { width: 412, height: 915 }]) {
  const size = `${viewport.width}x${viewport.height}`

  test(`${size}: the Item Details panel stays inside the screen`, async () => {
    const { context, panel } = await openItemDetails(viewport)
    try {
      const rect = await box(panel)
      assert.ok(rect.left >= 0, `panel left edge is ${rect.left}px at ${size}`)
      assert.ok(rect.right <= rect.viewport, `panel right edge is ${rect.right}px, viewport ${rect.viewport}px at ${size}`)
    } finally {
      await context.close()
    }
  })

  test(`${size}: the first letters of the panel text are on screen`, async () => {
    const { context, panel } = await openItemDetails(viewport)
    try {
      const lefts = await panel.evaluate((node) => [...node.querySelectorAll('h2, h3, p')]
        .filter((element) => element.textContent?.trim())
        .map((element) => ({ text: element.textContent.trim().slice(0, 30), left: element.getBoundingClientRect().left })))
      const clipped = lefts.filter((entry) => entry.left < 0).map((entry) => `${entry.text} (${entry.left}px)`)
      assert.deepEqual(clipped, [], `text starting off screen at ${size}`)
    } finally {
      await context.close()
    }
  })
}

test('1280x800: the desktop panel keeps its place (600px wide, 40px from the right)', async () => {
  const { context, panel } = await openItemDetails({ width: 1280, height: 800 })
  try {
    const rect = await box(panel)
    assert.deepEqual({ left: rect.left, right: rect.right, width: rect.width, top: rect.top }, { left: 640, right: 1240, width: 600, top: 72 })
  } finally {
    await context.close()
  }
})
