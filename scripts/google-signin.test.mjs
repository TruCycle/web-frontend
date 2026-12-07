// TC-038: Google Identity Services must initialize once per auth load and must
// not re-initialize or re-render on toast/form re-renders.
import assert from 'node:assert/strict'
import { createServer as createNetServer } from 'node:net'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { createServer } from 'vite'

import { createLoader } from './ts-module-loader.mjs'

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

const fakeGsiScript = `
  window.__gsiCalls = { initialize: 0, renderButton: 0, prompt: 0, cancel: 0, lastCallback: null, lastContext: null };
  window.google = {
    accounts: {
      id: {
        initialize(config) {
          window.__gsiCalls.initialize += 1;
          window.__gsiCalls.lastCallback = config.callback;
          window.__gsiCalls.lastContext = config.context || null;
        },
        renderButton(parent, options) {
          window.__gsiCalls.renderButton += 1;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = 'Continue with Google (' + (options.text || '') + ')';
          parent.appendChild(btn);
        },
        prompt() {
          window.__gsiCalls.prompt += 1;
        },
        cancel() {
          window.__gsiCalls.cancel += 1;
        }
      }
    }
  };
`

before(async () => {
  process.env.VITE_GOOGLE_CLIENT_ID = 'test-google-client.apps.googleusercontent.com'
  const port = await freePort()
  server = await createServer({
    root,
    logLevel: 'error',
    server: { host: '127.0.0.1', port, strictPort: true },
  })
  await server.listen()
  origin = `http://127.0.0.1:${port}`
  browser = await chromium.launch()
})

after(async () => {
  await browser?.close()
  await server?.close()
})

test('initializeGoogleIdentity initializes GSI once for shared clientId and updates the live callback', () => {
  const load = createLoader()
  const { initializeGoogleIdentity } = load('src/shared/lib/google/googleIdentity.ts')
  const initConfigs = []
  const accountsId = {
    initialize: (cfg) => initConfigs.push(cfg),
    renderButton: () => {},
    prompt: () => {},
    cancel: () => {},
  }

  const received = []
  initializeGoogleIdentity(accountsId, {
    clientId: 'client-1',
    context: 'signin',
    autoSelect: false,
    cancelOnTapOutside: true,
    callback: (res) => received.push(['one-tap', res.credential]),
  })
  // Button shares the initialized client without overriding One Tap options.
  initializeGoogleIdentity(accountsId, {
    clientId: 'client-1',
    callback: (res) => received.push(['button', res.credential]),
  })

  assert.equal(initConfigs.length, 1, 'should call accountsId.initialize once')
  initConfigs[0].callback({ credential: 'tok-1' })
  assert.deepEqual(received, [['button', 'tok-1']])

  // Explicit context change (signin -> signup) re-initializes once.
  initializeGoogleIdentity(accountsId, {
    clientId: 'client-1',
    context: 'signup',
    callback: (res) => received.push(['signup', res.credential]),
  })
  assert.equal(initConfigs.length, 2)
  assert.equal(initConfigs[1].context, 'signup')
})

test('login page initializes Google Identity Services once on load and zero additional times while typing', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const googleAuthRequests = []
  try {
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.href === 'https://accounts.google.com/gsi/client') {
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: fakeGsiScript })
      }
      if (url.origin !== origin) return route.abort()
      const qaUser = { id: '11111111-1111-4111-8111-111111111111', email: 'qa@example.com', firstName: 'QA', roles: ['customer'] }
      if (url.pathname === '/api/auth/google' && route.request().method() === 'POST') {
        googleAuthRequests.push(route.request().postDataJSON())
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            status: 'success',
            message: 'OK',
            data: {
              user: qaUser,
              tokens: {
                accessToken: 'synthetic-access-token',
                refreshToken: 'synthetic-refresh-token',
              },
            },
          }),
        })
      }
      if (url.pathname === '/api/auth/me' && googleAuthRequests.length > 0) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'success', message: 'OK', data: { user: qaUser } }),
        })
      }
      if (url.pathname.startsWith('/api/')) {
        return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' })
      }
      return route.continue()
    })

    const page = await context.newPage()
    await page.goto(`${origin}/login`, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: /Continue with Google/ }).waitFor({ state: 'visible', timeout: 30_000 })

    const initialCalls = await page.evaluate(() => ({
      initialize: window.__gsiCalls.initialize,
      renderButton: window.__gsiCalls.renderButton,
      prompt: window.__gsiCalls.prompt,
    }))
    assert.equal(initialCalls.initialize, 1, `expected 1 GSI initialize on /login load, saw ${initialCalls.initialize}`)

    // Typing into email and password fields re-renders LoginPage; GSI must not re-run.
    await page.getByLabel('Email Address').fill('member@example.com')
    await page.getByPlaceholder('8 characters min').fill('Password123!')

    const afterTyping = await page.evaluate(() => ({
      initialize: window.__gsiCalls.initialize,
      renderButton: window.__gsiCalls.renderButton,
      prompt: window.__gsiCalls.prompt,
    }))
    assert.deepEqual(afterTyping, initialCalls, 'typing in login form must not re-initialize or re-render Google Sign-In')

    // Credential callback still exchanges the Google token with the backend.
    await page.evaluate(() => window.__gsiCalls.lastCallback({ credential: 'fake-id-token' }))
    await page.waitForFunction(() => window.location.pathname === '/dashboard', null, { timeout: 10_000 })
    assert.deepEqual(googleAuthRequests, [{ id_token: 'fake-id-token' }])
  } finally {
    await context.close()
  }
})
