import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (file) => readFileSync(path.join(root, file), 'utf8')

// Cloudflare `_headers` format: an unindented path line, then indented `Name: value` lines.
export function parseHeadersFile(source) {
  const rules = new Map()
  let current = null
  for (const line of source.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    if (!/^\s/.test(line)) {
      current = new Map()
      rules.set(line.trim(), current)
      continue
    }
    assert.ok(current, `Header line before any path: ${line}`)
    const separator = line.indexOf(':')
    assert.ok(separator > 0, `Malformed header line: ${line}`)
    current.set(line.slice(0, separator).trim().toLowerCase(), line.slice(separator + 1).trim())
  }
  return rules
}

export function parseCsp(value) {
  return new Map(value.split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
    const [name, ...sources] = part.split(/\s+/)
    return [name.toLowerCase(), sources]
  }))
}

const allPaths = () => {
  const rules = parseHeadersFile(read('public/_headers'))
  const headers = rules.get('/*')
  assert.ok(headers, 'public/_headers must have a /* rule')
  return headers
}

test('frame, referrer and permissions headers apply to every path', () => {
  const headers = allPaths()
  assert.equal(headers.get('x-frame-options'), 'DENY')
  assert.equal(headers.get('x-robots-tag'), 'index, follow', 'production indexing header is unchanged')
  // The document's <meta name="referrer"> overrides the header, so both must agree.
  const meta = read('index.html').match(/<meta\s+name="referrer"\s+content="([^"]+)"/)
  assert.ok(meta, 'index.html keeps its referrer meta tag')
  assert.equal(headers.get('referrer-policy'), meta[1])
  const permissions = Object.fromEntries((headers.get('permissions-policy') ?? '').split(',').map((entry) => {
    const [feature, allow] = entry.trim().split('=')
    return [feature, allow]
  }))
  assert.equal(permissions.camera, '(self)', 'QR scanner and photo capture use the camera')
  assert.equal(permissions.geolocation, '(self)', 'found-items location uses geolocation')
  for (const feature of ['microphone', 'payment', 'usb', 'serial', 'hid', 'bluetooth', 'midi', 'display-capture', 'browsing-topics']) {
    assert.equal(permissions[feature], '()', `${feature} is disabled`)
  }
  for (const [feature, allow] of Object.entries(permissions)) {
    if (!['camera', 'geolocation'].includes(feature)) assert.equal(allow, '()', `${feature} must be off`)
  }
})

test('CSP is report-only for now, with the fixed hardening directives', () => {
  const headers = allPaths()
  assert.equal(headers.has('content-security-policy'), false, 'CSP must not be enforced yet')
  assert.equal(headers.has('strict-transport-security'), false, 'HSTS is a Cloudflare edge setting, not _headers')
  const value = headers.get('content-security-policy-report-only')
  assert.ok(value, 'Content-Security-Policy-Report-Only is present')
  const csp = parseCsp(value)
  assert.deepEqual(csp.get('frame-ancestors'), ["'none'"])
  assert.deepEqual(csp.get('object-src'), ["'none'"])
  assert.deepEqual(csp.get('base-uri'), ["'self'"])
  assert.deepEqual(csp.get('default-src'), ["'self'"])
  for (const directive of ['script-src', 'connect-src', 'img-src']) assert.ok(csp.get(directive)?.includes("'self'"), `${directive} allows self`)
  for (const unsafe of ["'unsafe-inline'", "'unsafe-eval'", '*', 'https:', 'http:']) {
    assert.equal(csp.get('script-src').includes(unsafe), false, `script-src must not allow ${unsafe}`)
  }
  for (const source of ['blob:', 'data:']) assert.ok(csp.get('img-src').includes(source), `img-src allows ${source} previews`)
  for (const origin of ['https://api.trucycle.co.uk', 'wss://api.trucycle.co.uk', 'https://api-staging.trucycle.co.uk', 'wss://api-staging.trucycle.co.uk']) {
    assert.ok(csp.get('connect-src').includes(origin), `connect-src allows ${origin}`)
  }
})

// Origins that appear in source but are never loaded or connected to by the app
// (plain navigation links, XML namespaces, schema identifiers, placeholders).
const notLoaded = new Map([
  ['http://www.w3.org', 'SVG/XML namespace'],
  ['https://schema.org', 'JSON-LD vocabulary'],
  ['https://trucycle.co.uk', 'own canonical/share URLs'],
  ['https://return.invalid', 'URL-parsing placeholder'],
  ['https://vite.dev', 'config comment'],
  ['https://www.instagram.com', 'social link'],
  ['https://www.linkedin.com', 'social link'],
  ['https://www.tiktok.com', 'social link'],
  ['https://x.com', 'social link'],
  ['https://youtube.com', 'social link'],
  ['https://www.gov.uk', 'guidance link'],
  ['https://find-and-update.company-information.service.gov.uk', 'Companies House link'],
  ['https://www.openstreetmap.org', 'map attribution link'],
])

function sourceFiles(directory) {
  return readdirSync(directory).flatMap((name) => {
    const full = path.join(directory, name)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    return /\.(tsx?|jsx?|mjs|css|html|svg|json)$/.test(name) ? [full] : []
  })
}

export function referencedOrigins() {
  const files = [...sourceFiles(path.join(root, 'src')), path.join(root, 'index.html'), path.join(root, 'vite.config.ts')]
  const origins = new Map()
  for (const file of files) {
    for (const [url] of readFileSync(file, 'utf8').matchAll(/\b(?:https?|wss?):\/\/[a-z0-9.{}-]+/gi)) {
      const origin = url.toLowerCase().replace(/\{[^}]*\}/g, '*')
      if (!origins.has(origin)) origins.set(origin, path.relative(root, file))
    }
  }
  return origins
}

function sourceMatches(source, origin) {
  if (source === origin) return true
  const [scheme, host] = origin.split('://')
  const match = source.match(/^([a-z]+):\/\/(.+?)(\/.*)?$/)
  if (!match || match[1] !== scheme) return false
  const pattern = match[2]
  if (pattern.startsWith('*.')) return host === pattern || host.endsWith(pattern.slice(1))
  return host === pattern
}

test('every external origin referenced in src/ and index.html is covered by the CSP', () => {
  const csp = parseCsp(allPaths().get('content-security-policy-report-only') ?? '')
  const sources = [...csp.values()].flat()
  const missing = []
  for (const [origin, file] of referencedOrigins()) {
    if (notLoaded.has(origin)) continue
    if (!sources.some((source) => sourceMatches(source, origin))) missing.push(`${origin} (${file})`)
  }
  assert.deepEqual(missing, [], 'Add new third-party origins to the CSP in public/_headers, or to notLoaded with a reason')
})

test('origins configured outside src/ are covered too', () => {
  const csp = parseCsp(allPaths().get('content-security-policy-report-only') ?? '')
  const staging = read('scripts/build-staging.mjs')
  const hosts = [...staging.matchAll(/VITE_POSTHOG_HOST: [^\n]*'(https:\/\/[^']+)'/g)].map((match) => match[1])
  assert.ok(hosts.length > 0, 'staging build names its PostHog ingestion host')
  for (const url of hosts) {
    assert.ok(csp.get('connect-src').includes(url), `connect-src allows PostHog host ${url}`)
  }
})

test('index.html has no executable inline scripts that a strict script-src would block', () => {
  const html = read('index.html')
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  for (const [, attributes, body] of scripts) {
    if (/\bsrc=/.test(attributes)) continue
    assert.match(attributes, /type="application\/ld\+json"/, `inline executable script found: ${body.slice(0, 60)}`)
  }
})
