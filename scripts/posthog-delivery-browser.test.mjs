import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build } from 'vite'
import puppeteer from 'puppeteer'
import { startStaticServer } from './prerender.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const source = file => JSON.stringify(fileURLToPath(new URL('../src/shared/lib/analytics/' + file, import.meta.url)))

test('real SDK drops pending batches and retries after consent withdrawal', { timeout: 60_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'trucycle-consent-'))
  let server, browser
  try {
    await writeFile(join(directory, 'index.html'), '<!doctype html><title>Consent test</title><button id="accept">Accept</button><button id="reject">Reject</button><script type="module" src="/entry.ts"></script>')
    await writeFile(join(directory, 'entry.ts'), `
      import { setTrackingConsentStatus, subscribeTrackingConsent } from ${source('trackingConsent.ts')};
      import { syncPostHogConsent, trackPostHogPageview } from ${source('posthogAnalytics.ts')};
      subscribeTrackingConsent(syncPostHogConsent);
      document.querySelector('#accept').onclick = () => { setTrackingConsentStatus('accepted'); trackPostHogPageview('/browse'); };
      document.querySelector('#reject').onclick = () => setTrackingConsentStatus('rejected');
    `)
    await build({
      root: directory, configFile: false, envDir: false, logLevel: 'error',
      resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
      define: {
        'import.meta.env.VITE_POSTHOG_PROJECT_TOKEN': JSON.stringify('synthetic-project'),
        'import.meta.env.VITE_POSTHOG_HOST': JSON.stringify('https://collector.example.test'),
      },
      build: { outDir: join(directory, 'dist'), emptyOutDir: true },
    })
    server = await startStaticServer({ directory: join(directory, 'dist') })
    const origin = `http://127.0.0.1:${server.address().port}`
    browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'], ...(process.env.CHROME_EXECUTABLE_PATH ? { executablePath: process.env.CHROME_EXECUTABLE_PATH } : {}) })
    for (const scenario of ['batch', 'retry']) {
      const context = await browser.createBrowserContext()
      try {
        const page = await context.newPage()
        // PostHog filters HeadlessChrome as a bot; exercise real event delivery.
        await page.setUserAgent((await browser.userAgent()).replace('HeadlessChrome', 'Chrome'))
        const requests = []
        const diagnostics = []
        page.on('pageerror', error => diagnostics.push(error.message))
        await page.setRequestInterception(true)
        page.on('request', request => {
          const url = new URL(request.url())
          diagnostics.push(url.origin + url.pathname)
          if (url.origin === origin) return void request.continue()
          if (url.origin === 'https://collector.example.test' && ['/e/', '/i/v0/e/'].includes(url.pathname)) {
            requests.push(Date.now())
            return void request.respond({ status: scenario === 'retry' ? 500 : 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"status":1}' })
          }
          // No traffic can reach a provider, auth service or production API.
          return void request.abort()
        })
        await page.goto(origin + '/cookies', { waitUntil: 'networkidle0' })
        assert.equal(requests.length, 0, 'unknown consent')
        await page.click('#reject'); await wait(500)
        assert.equal(requests.length, 0, 'rejected consent')
        await page.click('#accept')
        if (scenario === 'retry') {
          const deadline = Date.now() + 10_000
          while (!requests.length && Date.now() < deadline) await wait(50)
          assert.ok(requests.length, 'positive control: accepted event must reach the failing collector; ' + JSON.stringify(diagnostics))
        } else {
          await page.waitForNetworkIdle({ idleTime: 100 })
          await wait(300)
        }
        const withdrawnAt = await page.evaluate(() => {
          document.querySelector('#reject').click()
          return Date.now()
        })
        await wait(scenario === 'retry' ? 12_000 : 4_000)
        assert.equal(requests.filter(at => at > withdrawnAt).length, 0, scenario + ': no delivery after withdrawal')
        const remaining = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter(key => key.startsWith('ph_synthetic-project_')))
        assert.deepEqual(remaining, [], 'project identifiers removed')
      } finally { await context.close() }
    }
  } finally {
    if (browser) await browser.close()
    if (server) await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  }
})
