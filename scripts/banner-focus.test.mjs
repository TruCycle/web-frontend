// TC-041 / WCAG 2.4.11: while the cookie banner is open, a focused control must
// not be hidden behind it. Renders the real app with Vite and Chromium at a
// phone size (390x664, the QA device) and a desktop size (1280x800). All API and
// third-party requests are blocked, so no account, network data or consent
// choice is involved: the banner stays open for the whole test.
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

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createNetServer().once('error', reject).listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

before(async () => {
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

async function openHome(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  // Only the local dev server is reachable; the app's API calls get a 503.
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, body: '{}', contentType: 'application/json' })
    return route.continue()
  })
  const page = await context.newPage()
  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('region', { name: 'Cookie preferences' }).waitFor({ state: 'visible', timeout: 60_000 })
  await page.locator('#landing-item-search').waitFor({ state: 'visible', timeout: 60_000 })
  return { context, page }
}

// Pixels of the focused element hidden behind the banner (0 = fully visible),
// or null when focus is inside the banner itself.
function hiddenByBanner() {
  const banner = document.querySelector('section[aria-label="Cookie preferences"]')
  const active = document.activeElement
  if (!banner || !active || active === document.body || banner.contains(active)) return null
  const a = active.getBoundingClientRect()
  const b = banner.getBoundingClientRect()
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return {
    label: active.getAttribute('aria-label') || active.id || active.textContent?.trim().slice(0, 40) || active.tagName,
    hidden: width > 0 && height > 0 ? Math.round(height) : 0,
  }
}

// Waits until the page has stopped scrolling (the site uses smooth scrolling).
const settle = (page) => page.evaluate(() => new Promise((resolve) => {
  let last = -1
  let still = 0
  const started = performance.now()
  const tick = () => {
    still = window.scrollY === last ? still + 1 : 0
    last = window.scrollY
    if (still >= 5 || performance.now() - started > 2000) resolve()
    else requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}))

for (const viewport of [{ width: 390, height: 664 }, { width: 1280, height: 800 }]) {
  const size = `${viewport.width}x${viewport.height}`

  test(`${size}: the focused home Search box is not hidden by the cookie banner`, async () => {
    const { context, page } = await openHome(viewport)
    try {
      await page.locator('#landing-item-search').focus()
      await settle(page)
      const result = await page.evaluate(hiddenByBanner)
      assert.equal(result?.hidden, 0, `Search box hidden behind the banner by ${result?.hidden}px at ${size}`)
    } finally {
      await context.close()
    }
  })

  test(`${size}: no control reached with Tab is hidden by the cookie banner`, async () => {
    const { context, page } = await openHome(viewport)
    try {
      const hidden = []
      let outside = 0
      for (let step = 0; step < 80 && outside < 40; step += 1) {
        await page.keyboard.press('Tab')
        await settle(page)
        const result = await page.evaluate(hiddenByBanner)
        if (!result) continue
        outside += 1
        if (result.hidden > 0) hidden.push(`${result.label} (${result.hidden}px)`)
      }
      assert.ok(outside >= 10, `expected to reach at least 10 controls outside the banner, reached ${outside}`)
      assert.deepEqual(hidden, [], `controls hidden behind the banner at ${size}`)
    } finally {
      await context.close()
    }
  })

  test(`${size}: the banner still offers both choices and leaves the stored choice unset`, async () => {
    const { context, page } = await openHome(viewport)
    try {
      await page.locator('#landing-item-search').focus()
      await settle(page)
      const banner = page.getByRole('region', { name: 'Cookie preferences' })
      assert.equal(await banner.getByRole('button', { name: 'Reject optional' }).isVisible(), true)
      assert.equal(await banner.getByRole('button', { name: 'Accept optional' }).isVisible(), true)
      const stored = await page.evaluate(() => Object.keys(window.localStorage).filter((key) => /consent/i.test(key)))
      assert.deepEqual(stored, [], 'focusing a control must not record a consent choice')
    } finally {
      await context.close()
    }
  })
}
