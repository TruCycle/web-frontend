// R3A-04 follow-up: the partner shop panel (Create New Shop / Edit Shop on
// /partner/settings) had the same layout as the donor's Item Details panel:
// on phones it sat 40px off the left edge (x = -40, width = viewport). Renders
// the real app with Vite and Playwright Chromium at the QA phone sizes
// (390x664, 412x915), the first one turned sideways (664x390: this panel is
// up to 720px wide, so a 640px breakpoint is not enough) and at desktop
// (1280x800). Only the local dev server is
// reachable; /api/ answers come from the local fixtures below (a signed-in
// partner with one shop).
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

const userId = '00000000-0000-4000-8000-0000000000b1'
const user = { id: userId, email: 'partner@example.test', firstName: 'Pat', lastName: 'Partner', roles: ['customer', 'partner'] }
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
const shops = [{
  id: '00000000-0000-4000-8000-0000000000c1',
  name: 'QA TEST corner shop',
  phone_number: '+44 20 7946 0000',
  address_line: '1 Test Street',
  postcode: 'E1 6AN',
  latitude: 51.52,
  longitude: -0.07,
  active: true,
  opening_hours: { days: ['Mon', 'Tue'], open_time: '09:00', close_time: '17:00' },
  acceptable_categories: ['furniture'],
  operational_notes: 'Ring the bell at the side door.',
}]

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

async function openShopPanel(viewport, { button, heading }) {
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
    if (url.pathname === '/api/shops/me') return json(shops)
    if (url.pathname === '/api/auth/me') return json({ user })
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' })
  })
  const page = await context.newPage()
  await page.goto(`${origin}/partner/settings`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { name: 'QA TEST corner shop' }).waitFor({ state: 'visible', timeout: 60_000 })
  await page.getByRole('button', { name: button, exact: true }).click()
  const panel = page.locator('aside').filter({ has: page.getByRole('heading', { name: heading, exact: true }) })
  await panel.waitFor({ state: 'visible' })
  return { context, page, panel }
}

const box = (panel) => panel.evaluate((node) => {
  const rect = node.getBoundingClientRect()
  return { left: rect.left, right: rect.right, width: rect.width, top: rect.top, viewport: document.documentElement.clientWidth }
})

const panels = [
  { button: 'Create New Shop', heading: 'Create New Shop', submit: 'Create shop' },
  { button: 'Edit details', heading: 'Edit Shop', submit: 'Save changes' },
]

// Scrolls every scrollable box around the last button to its end, then
// returns the panel bottom and the part of the button left uncovered by the
// viewport and by any box that clips it.
const fit = (panel, submit) => panel.evaluate((node, name) => {
  const buttons = [...node.querySelectorAll('button')].filter((element) => element.textContent?.trim() === name)
  const button = buttons.at(-1)
  if (!button) return { missing: true }
  for (let element = button.parentElement; element && element !== document.documentElement; element = element.parentElement) {
    const { overflowY } = getComputedStyle(element)
    if (overflowY === 'auto' || overflowY === 'scroll') element.scrollTop = element.scrollHeight
  }
  let top = 0
  let bottom = window.innerHeight
  for (let element = button.parentElement; element && element !== document.body; element = element.parentElement) {
    const { overflowY } = getComputedStyle(element)
    if (overflowY === 'visible') continue
    const rect = element.getBoundingClientRect()
    top = Math.max(top, rect.top)
    bottom = Math.min(bottom, rect.bottom)
  }
  const rect = button.getBoundingClientRect()
  return {
    panelBottom: node.getBoundingClientRect().bottom,
    viewportHeight: window.innerHeight,
    buttonTop: rect.top,
    buttonBottom: rect.bottom,
    visibleTop: top,
    visibleBottom: bottom,
  }
}, submit)

for (const viewport of [{ width: 390, height: 664 }, { width: 412, height: 915 }, { width: 664, height: 390 }]) {
  const size = `${viewport.width}x${viewport.height}`

  for (const target of panels) {
    test(`${size}: the ${target.heading} panel stays inside the screen`, async () => {
      const { context, panel } = await openShopPanel(viewport, target)
      try {
        const rect = await box(panel)
        assert.ok(rect.left >= 0, `panel left edge is ${rect.left}px at ${size}`)
        assert.ok(rect.right <= rect.viewport, `panel right edge is ${rect.right}px, viewport ${rect.viewport}px at ${size}`)
      } finally {
        await context.close()
      }
    })
  }

  test(`${size}: the first letters of the Create New Shop panel text and fields are on screen`, async () => {
    const { context, panel } = await openShopPanel(viewport, panels[0])
    try {
      const lefts = await panel.evaluate((node) => [...node.querySelectorAll('h2, h3, p, label, input, textarea, select')]
        .filter((element) => element.getClientRects().length > 0)
        .map((element) => ({
          text: (element.textContent?.trim() || element.getAttribute('name') || element.tagName).slice(0, 30),
          left: element.getBoundingClientRect().left,
        })))
      const clipped = lefts.filter((entry) => entry.left < 0).map((entry) => `${entry.text} (${entry.left}px)`)
      assert.deepEqual(clipped, [], `content starting off screen at ${size}`)
    } finally {
      await context.close()
    }
  })
}

for (const target of panels) {
  test(`1280x800: the desktop ${target.heading} panel keeps its place (720px wide, 40px from the right)`, async () => {
    const { context, panel } = await openShopPanel({ width: 1280, height: 800 }, target)
    try {
      const rect = await box(panel)
      assert.deepEqual({ left: rect.left, right: rect.right, width: rect.width, top: rect.top }, { left: 520, right: 1240, width: 720, top: 72 })
    } finally {
      await context.close()
    }
  })
}

// Short screens: the panel starts 72px down, so a fixed 90vh height ran past
// the bottom of a 390px-tall screen, and with page scroll locked the last
// button could not be reached.
for (const viewport of [{ width: 664, height: 390 }, { width: 390, height: 664 }, { width: 412, height: 915 }, { width: 1280, height: 800 }]) {
  const size = `${viewport.width}x${viewport.height}`

  for (const target of panels) {
    test(`${size}: the ${target.heading} panel ends on screen and its "${target.submit}" button can be scrolled fully into view`, async () => {
      const { context, panel } = await openShopPanel(viewport, target)
      try {
        const result = await fit(panel, target.submit)
        assert.ok(!result.missing, `no "${target.submit}" button in the panel at ${size}`)
        assert.ok(result.panelBottom <= result.viewportHeight, `panel bottom is ${result.panelBottom}px, screen ${result.viewportHeight}px tall at ${size}`)
        // Less than 1px is sub-pixel rounding of the scroll position (90vh of
        // 915px is 823.5px), not a clipped button.
        assert.ok(result.buttonTop > result.visibleTop - 1 && result.buttonBottom < result.visibleBottom + 1,
          `"${target.submit}" spans ${result.buttonTop}-${result.buttonBottom}px, visible area ${result.visibleTop}-${result.visibleBottom}px at ${size}`)
      } finally {
        await context.close()
      }
    })
  }
}

// The md breakpoint edge: below 768px the panel is flush right, from 768px it
// sits 40px in from the right edge.
for (const { viewport, right } of [{ viewport: { width: 767, height: 900 }, right: 767 }, { viewport: { width: 768, height: 900 }, right: 728 }]) {
  const size = `${viewport.width}x${viewport.height}`
  test(`${size}: the Create New Shop panel stays inside the screen at the md breakpoint edge`, async () => {
    const { context, panel } = await openShopPanel(viewport, panels[0])
    try {
      const rect = await box(panel)
      assert.ok(rect.left >= 0, `panel left edge is ${rect.left}px at ${size}`)
      assert.equal(rect.right, right, `panel right edge at ${size}`)
    } finally {
      await context.close()
    }
  })
}
