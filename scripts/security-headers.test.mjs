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

test('CSP is enforced, with the fixed hardening directives', () => {
  const headers = allPaths()
  assert.equal(headers.has('content-security-policy-report-only'), false, 'report-only CSP is retired once enforced')
  assert.equal(headers.has('strict-transport-security'), false, 'HSTS is a Cloudflare edge setting, not _headers')
  const value = headers.get('content-security-policy')
  assert.ok(value, 'Content-Security-Policy is present')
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

// Each external URL the browser loads, and the directives that must allow it.
// Keep one representative URL per use; a discovered origin must be the origin
// of at least one entry here (or be listed in notLoaded).
//
// Limits: the scan only sees literal origins in src/, index.html and
// vite.config.ts. Hosts built inside template strings or supplied by env vars
// (VITE_API_BASE_URL, VITE_WS_URL) and URLs returned by the
// API (cdn.trucycle.com QR codes, badge icons) are invisible to it, so they are
// listed here by hand.
export const expectedLoads = new Map([
  // API and Socket.IO (env-configured).
  ['https://api.trucycle.co.uk/items', ['connect-src']],
  ['wss://api.trucycle.co.uk/socket.io/', ['connect-src']],
  ['https://api-staging.trucycle.co.uk/items', ['connect-src']],
  ['wss://api-staging.trucycle.co.uk/socket.io/', ['connect-src']],
  // Backend QR fallback (API response): shown in an <img> and fetched for download.
  ['https://cdn.trucycle.com/qr/item.png', ['img-src', 'connect-src']],
  // Cloudinary uploads and delivery.
  ['https://api.cloudinary.com/v1_1/cloud/image/upload', ['connect-src']],
  ['https://res.cloudinary.com/cloud/image/upload/item.png', ['img-src', 'connect-src']],
  ['https://api.postcodes.io/postcodes', ['connect-src']],
  ['https://a.tile.openstreetmap.org/1/1/1.png', ['img-src']],
  ['https://images.unsplash.com/photo-1', ['img-src']],
  // PostHog (EU host pinned in posthogAnalytics.ts).
  ['https://eu.i.posthog.com/e/', ['connect-src']],
  // GA4 (Google's CSP guidance for GA4 with Google signals).
  ['https://www.googletagmanager.com/gtag/js', ['script-src', 'img-src', 'connect-src']],
  ['https://region1.google-analytics.com/g/collect', ['img-src', 'connect-src']],
  ['https://region1.analytics.google.com/g/collect', ['connect-src']],
  ['https://stats.g.doubleclick.net/g/collect', ['img-src', 'connect-src']],
  ['https://www.google.com/ads/ga-audiences', ['img-src', 'connect-src']],
  // Partner-shop map embed.
  ['https://www.google.com/maps?output=embed', ['frame-src']],
  // Meta Pixel.
  ['https://connect.facebook.net/en_US/fbevents.js', ['script-src']],
  ['https://www.facebook.com/tr', ['img-src', 'connect-src']],
  // Google sign-in.
  ['https://accounts.google.com/gsi/client', ['script-src']],
  ['https://accounts.google.com/gsi/style', ['style-src']],
  ['https://accounts.google.com/gsi/button', ['frame-src']],
  ['https://accounts.google.com/gsi/status', ['connect-src']],
])

const fallback = (csp, directive) => csp.get(directive) ?? csp.get('default-src') ?? []

// CSP source matching for an absolute URL: scheme, host (with *. subdomain
// wildcards) and path (a trailing slash is a prefix, otherwise exact).
export function sourceAllows(source, url) {
  const target = new URL(url)
  if (/^[a-z][a-z0-9+.-]*:$/.test(source)) return target.protocol === source
  const match = source.match(/^([a-z][a-z0-9+.-]*):\/\/([^/:]+)(:\d+)?(\/.*)?$/i)
  if (!match) return false
  const [, scheme, host, , sourcePath] = match
  if (`${scheme.toLowerCase()}:` !== target.protocol) return false
  const hostOk = host.startsWith('*.')
    ? target.hostname.endsWith(host.slice(1)) && target.hostname !== host.slice(2)
    : target.hostname === host.toLowerCase()
  if (!hostOk) return false
  if (!sourcePath || sourcePath === '/') return true
  return sourcePath.endsWith('/') ? target.pathname.startsWith(sourcePath) : target.pathname === sourcePath
}

export function missingLoads(csp, expected) {
  const missing = []
  for (const [url, directives] of expected) {
    for (const directive of directives) {
      if (!fallback(csp, directive).some((source) => sourceAllows(source, url))) missing.push(`${directive} ${url}`)
    }
  }
  return missing
}

function originPattern(origin) {
  return new RegExp(`^${origin.replace(/[.]/g, '\\.').replace(/\*/g, '[^.]+')}$`)
}

test('coverage is per directive and path-aware', () => {
  const recaptcha = new Map([['https://www.google.com/recaptcha/api.js', ['script-src']]])
  assert.deepEqual(missingLoads(parseCsp("default-src 'self'; frame-src https://www.google.com/recaptcha/"), recaptcha), ['script-src https://www.google.com/recaptcha/api.js'])
  assert.deepEqual(missingLoads(parseCsp("script-src https://www.google.com/recaptcha/"), recaptcha), [])
  const oauth = new Map([['https://accounts.google.com/o/oauth2/auth', ['script-src']]])
  assert.equal(missingLoads(parseCsp('script-src https://accounts.google.com/gsi/'), oauth).length, 1)
  assert.equal(sourceAllows('https://accounts.google.com/gsi/client', 'https://accounts.google.com/gsi/client2'), false)
  assert.equal(sourceAllows('https://*.google.com', 'https://google.com/'), false)
  assert.equal(sourceAllows('https://*.google.com', 'https://www.google.com/x'), true)
  assert.equal(sourceAllows('https://api.trucycle.co.uk', 'wss://api.trucycle.co.uk/socket.io/'), false)
})

test('every expected load is allowed by the right CSP directive', () => {
  const csp = parseCsp(allPaths().get('content-security-policy') ?? '')
  assert.deepEqual(missingLoads(csp, expectedLoads), [], 'Allow these in public/_headers')
})

test('every external origin referenced in src/ and index.html has an expected use', () => {
  const known = [...expectedLoads.keys()].map((url) => new URL(url).origin)
  const missing = []
  for (const [origin, file] of referencedOrigins()) {
    if (notLoaded.has(origin)) continue
    const pattern = originPattern(origin)
    if (!known.some((candidate) => pattern.test(candidate))) missing.push(`${origin} (${file})`)
  }
  assert.deepEqual(missing, [], 'Add new third-party origins to expectedLoads (with directives) and to the CSP, or to notLoaded with a reason')
})

test('the CSP header stays under Cloudflare\'s 2,000-character header limit', () => {
  assert.ok((allPaths().get('content-security-policy') ?? '').length < 2000)
})

test('origins configured outside src/ are covered too', () => {
  const csp = parseCsp(allPaths().get('content-security-policy') ?? '')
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

// Railway serves production with Railpack's Caddy, which ignores public/_headers.
// The root Caddyfile must send the same headers (SEC-TC-REL-17).
export function parseCaddyHeaders(source) {
  const normalized = source.replace(/\r\n/g, '\n')
  const block = normalized.match(/^(?:\(security_headers\)\s*\{\n\t|\t)header \{\n([\s\S]*?)^\t+\}/m)
  assert.ok(block, 'Caddyfile has a security_headers snippet or site-wide header block')
  const headers = new Map()
  for (const line of block[1].split('\n')) {
    const match = line.match(/^\t{1,2}([A-Za-z-]+) "(.*)"$/)
    if (match) headers.set(match[1].toLowerCase(), match[2])
  }
  return headers
}

test('the Railway Caddyfile sends exactly the _headers security headers', () => {
  const source = read('Caddyfile').replace(/\r\n/g, '\n')
  const caddy = parseCaddyHeaders(source)
  // X-Robots-Tag "index, follow" is the browser default; staging sets noindex its own way.
  const expected = new Map([...allPaths()].filter(([name]) => name !== 'x-robots-tag'))
  for (const [name, value] of expected) {
    assert.equal(caddy.get(name), value, `Caddyfile ${name} must match public/_headers`)
  }
  assert.equal(caddy.get('x-content-type-options'), 'nosniff')
  assert.deepEqual([...caddy.keys()].sort(), [...expected.keys(), 'x-content-type-options'].sort(), 'no extra or unparsed headers')
  const blockMatch = source.match(/^(?:\(security_headers\)\s*\{\n\t|\t)header \{\n([\s\S]*?)^\t+\}/m)
  const unquoted = blockMatch[1].split('\n')
    .filter((line) => /^\t{1,2}[A-Za-z]/.test(line) && !/^\t{1,2}[A-Za-z-]+ ".*"$/.test(line))
  assert.deepEqual(unquoted, [], 'every header value is double-quoted')
  assert.equal(caddy.has('content-security-policy-report-only'), false, 'report-only CSP is retired once enforced')
  assert.equal(caddy.has('strict-transport-security'), false, 'HSTS is a Cloudflare edge setting')
  for (const value of caddy.values()) assert.equal(value.includes('"'), false, 'header values must not contain double quotes')
})

test('the Railway Caddyfile enforces canonical apex redirect, real 404s, SPA routing and hides private files', async () => {
  const source = read('Caddyfile').replace(/\r\n/g, '\n')
  assert.equal(source.includes('{{'), false, 'Railpack renders the Caddyfile as a Go template; avoid {{')
  assert.match(source, /^:\{\$PORT:80\} \{$/m, 'listens on Railway\'s $PORT')
  assert.match(source, /^\timport security_headers$/m, 'imports security_headers snippet in main site block')
  assert.match(source, /^\t@www host www\.trucycle\.co\.uk$/m, 'matches www alias')
  assert.match(source, /^\tredir @www https:\/\/trucycle\.co\.uk\{uri\} 301$/m, '301 redirects www to apex')
  assert.match(source, /^\troot \* \/app\/dist$/m, 'serves the Vite build')
  assert.doesNotMatch(source, /^\trespond\b/m, 'avoids top-level respond shadowed by handle directive priority')
  const healthHandleIndex = source.indexOf('\thandle /health {\n\t\trespond 200\n\t}')
  const fallbackHandleIndex = source.indexOf('\thandle {\n\t\terror 404\n\t}')
  assert.ok(healthHandleIndex >= 0, 'serves /health inside a handle block')
  assert.ok(fallbackHandleIndex > healthHandleIndex, 'evaluates handle /health before catch-all handle { error 404 }')
  assert.match(source, /^\t@static file \{path\} \{path\}\.html \{path\}\/index\.html$/m, 'matches static assets before SPA routing')
  assert.match(source, /^\t\terror 404$/m, 'triggers HTTP 404 on unknown routes')
  assert.match(source, /^\thandle_errors \{[\s\S]*?\t\t\timport security_headers[\s\S]*?rewrite \* \/index\.html[\s\S]*?file_server/m, 'applies security headers and renders SPA 404 view on 404 error')
  const spaMatch = source.match(/^\t@spa path_regexp spa (\S+)$/m)
  assert.ok(spaMatch, 'defines @spa path_regexp matcher')
  const spaRegex = new RegExp(spaMatch[1])
  const { default: generatedRoutes } = await import('../workers/staging-web/routes.generated.js')
  for (const route of generatedRoutes) {
    const samplePath = route
      .replace(':id', '123e4567-e89b-12d3-a456-426614174000')
      .replace(':viewRole', 'member')
    assert.equal(spaRegex.test(samplePath), true, `@spa must allow route ${samplePath}`)
  }
  assert.equal(spaRegex.test('/handoff'), true, '@spa must allow /handoff')
  for (const badPath of ['/does-not-exist-404', '/items/not-a-uuid', '/.env', '/_headers']) {
    assert.equal(spaRegex.test(badPath), false, `@spa must reject ${badPath} with 404`)
  }
  // Before Caddy 2.11.5 each hide line replaces the last, so there must be exactly one.
  const hideLines = source.match(/^\t+hide .*$/gm) ?? []
  assert.deepEqual(hideLines, ['\t\t\thide .git .env* _headers'], 'one hide line covering .git, .env* and _headers')
  assert.match(source, /^\t\t-Server$/m, 'drops the Server header')
})

test('the CSP allows no US PostHog host, in _headers or the Caddyfile', () => {
  const policies = [
    ['public/_headers', allPaths().get('content-security-policy') ?? ''],
    ['Caddyfile', parseCaddyHeaders(read('Caddyfile')).get('content-security-policy') ?? ''],
  ]
  for (const [file, policy] of policies) {
    assert.ok(policy.includes('https://eu.i.posthog.com'), `${file} allows the EU PostHog host`)
    assert.doesNotMatch(policy, /us\.i\.posthog\.com|us-assets\.i\.posthog\.com/, `${file} allows a US PostHog host`)
  }
})
