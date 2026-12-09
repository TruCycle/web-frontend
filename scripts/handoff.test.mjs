import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import test from 'node:test'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(path.join(root, 'package.json'))
const ts = require('typescript')
const jsQR = require('jsqr')
const src = path.join(root, 'src')

class MemoryStorage {
  values = new Map()
  fault = () => false
  getItem(key) { if (this.fault('get', key)) throw Error('blocked'); return this.values.get(key) ?? null }
  setItem(key, value) { if (this.fault('set', key)) throw Error('quota'); this.values.set(key, value) }
  removeItem(key) { if (this.fault('remove', key)) throw Error('blocked'); this.values.delete(key) }
}

// JSX is turned into plain { type, props } objects so components can be inspected without a DOM.
const jsxRuntime = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }), Fragment: 'Fragment' }

/**
 * Loads src modules through the TypeScript transpiler into one vm context.
 * `stubs` replaces bare packages or '@/...' modules; anything else must be under src/.
 */
function harness({ stubs = {}, importMetaEnv = {}, globals = {} } = {}) {
  const resolvedStubs = {
    '@/shared/lib/analytics/posthogAnalytics': { beginInvestorAction: () => () => {} },
    ...stubs,
  }
  const cache = new Map()
  let transport = () => { throw Error('Unexpected network request: inject a synthetic transport') }
  const context = vm.createContext({
    Error, TypeError, RangeError, DOMException, AbortController, Date, Promise, URL, Map, Set, JSON, TextEncoder,
    setTimeout, clearTimeout, crypto, encodeURIComponent, atob,
    fetch: (...args) => transport(...args), __importMetaEnv: importMetaEnv, ...globals,
  })
  function resolve(from, name) {
    const base = name.startsWith('@/') ? path.join(src, name.slice(2)) : path.resolve(path.dirname(from), name)
    for (const candidate of [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts')]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate
    }
    throw Error('Cannot resolve ' + name)
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file)
    if (!file.startsWith(src + path.sep)) throw Error('Unexpected import outside src')
    const exports = {}
    cache.set(file, exports)
    const source = fs.readFileSync(file, 'utf8').replaceAll('import.meta.env', '__importMetaEnv')
    const code = ts.transpileModule(source, { fileName: file, compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: false,
    } }).outputText
    const requireModule = (name) => {
      if (name in resolvedStubs) return resolvedStubs[name]
      if (name === 'react/jsx-runtime') return jsxRuntime
      if (!name.startsWith('@/') && !name.startsWith('.')) throw Error('Unstubbed package ' + name)
      return load(resolve(file, name))
    }
    vm.runInContext('(function(exports, require) {' + code + '\n})', context, { filename: file })(exports, requireModule)
    return exports
  }
  return {
    load: (relative) => load(path.join(root, relative)),
    transport: (next) => { transport = next },
  }
}

const envStub = (enableHandoffV2) => ({ env: { apiBaseUrl: 'https://synthetic.invalid', enableHandoffV2 } })
const response = (status, data) => ({ ok: status >= 200 && status < 300, status, json: async () => data })
const token = 'tok_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t'
const handoffUrl = 'https://trucycle.co.uk/handoff#' + token

// ---------------------------------------------------------------- flag gate

test('VITE_HANDOFF_V2 is off unless explicitly turned on', () => {
  for (const [value, expected] of [[undefined, false], ['', false], ['false', false], ['0', false], ['off', false], ['true', true], ['1', true]]) {
    const { env } = harness({ importMetaEnv: value === undefined ? {} : { VITE_HANDOFF_V2: value } }).load('src/shared/lib/config/env.ts')
    assert.equal(env.enableHandoffV2, expected, String(value))
  }
})

test('flag off: the handoff gate is closed and the /handoff route is not registered', () => {
  const off = harness({ stubs: { '@/shared/lib/config/env': envStub(false) } })
  assert.equal(off.load('src/features/handoff/lib/handoffAvailability.ts').isHandoffV2Enabled(), false)
  const routeStubs = (flag) => ({
    '@/shared/lib/config/env': envStub(flag),
    react: { lazy: (factory) => ({ lazy: factory }), Suspense: 'Suspense' },
    'react-router-dom': { Route: 'Route' },
    '@/shared/ui/loading/LoadingState': { LoadingState: 'LoadingState' },
  })
  assert.equal(harness({ stubs: routeStubs(false) }).load('src/app/routes/handoffRoute.tsx').handoffRoute, null)
  const on = harness({ stubs: routeStubs(true) }).load('src/app/routes/handoffRoute.tsx').handoffRoute
  assert.equal(on.type, 'Route')
  assert.equal(on.props.path, '/handoff')
})

test('flag on: the gate opens, and a bare 404 from the API closes it for the visit', () => {
  const h = harness({ stubs: { '@/shared/lib/config/env': envStub(true) } })
  const availability = h.load('src/features/handoff/lib/handoffAvailability.ts')
  let notified = 0
  availability.subscribeHandoffAvailability(() => { notified++ })
  assert.equal(availability.isHandoffV2Enabled(), true)
  availability.markHandoffUnavailable()
  availability.markHandoffUnavailable()
  assert.equal(availability.isHandoffV2Enabled(), false)
  assert.equal(notified, 1)
})

function parse(relative) {
  const file = path.join(root, relative)
  return ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
}

function guardedBy(node, flag, tree) {
  for (let current = node.parent; current; current = current.parent) {
    if (ts.isConditionalExpression(current) && current.condition.getText(tree).split(/\s*&&\s*/)[0] === flag &&
        (current.whenTrue === node || current.whenTrue.pos <= node.pos && node.end <= current.whenTrue.end)) return true
    if (ts.isBinaryExpression(current) && current.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
        current.left.getText(tree).split(/\s*&&\s*/)[0] === flag) return true
    if (ts.isIfStatement(current) && current.expression.getText(tree).split(/\s*&&\s*/)[0] === flag) return true
  }
  return false
}

test('flag off: every handoff entry point in existing screens sits behind the flag', () => {
  const screens = ['src/features/home/ui/Dashboard.tsx', 'src/features/listings/ui/YourListingsPage.tsx', 'src/features/collected/ui/CollectedItemsPage.tsx']
  let entryPoints = 0
  for (const relative of screens) {
    const tree = parse(relative)
    const visit = (node) => {
      if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && /^Handoff/.test(node.tagName.getText(tree))) {
        entryPoints++
        // Dialogs stay mounted on the build flag alone, so an open one can say "not available".
        assert.ok(guardedBy(node, 'handoffV2Built', tree), relative + ': ' + node.tagName.getText(tree) + ' is not behind handoffV2Built')
      }
      if (ts.isJsxAttribute(node) && node.name.getText(tree) === 'showHandoffAction') {
        entryPoints++
        assert.match(node.initializer.expression.getText(tree), /^handoffV2 && /, relative + ': showHandoffAction is not behind handoffV2')
      }
      if (ts.isJsxText(node) && /Scan to collect/.test(node.getText(tree))) {
        entryPoints++
        assert.ok(guardedBy(node, 'handoffV2', tree), relative + ': Scan to collect is not behind handoffV2')
      }
      ts.forEachChild(node, visit)
    }
    visit(tree)
    assert.match(fs.readFileSync(path.join(root, relative), 'utf8'), /const handoffV2 = useHandoffV2\(\)/)
  }
  assert.equal(entryPoints, 6)
})

function captureCalls(relative) {
  const tree = parse(relative)
  const calls = []
  const visit = (node) => {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'captureHandoffTokenFromLocation') calls.push({ node, tree })
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return calls
}

test('the fragment capture module is imported first in main.tsx, before App or any SDK', () => {
  const imports = parse('src/main.tsx').statements.filter(ts.isImportDeclaration).map((node) => node.moduleSpecifier.text)
  assert.equal(imports[0], '@/app/handoffCapture')
  assert.ok(imports.indexOf('@/app/App') > 0)
  assert.equal(captureCalls('src/main.tsx').length, 0)
  const calls = captureCalls('src/app/handoffCapture.ts')
  assert.equal(calls.length, 1)
  assert.ok(guardedBy(calls[0].node, 'env.enableHandoffV2', calls[0].tree))
  // Everything the capture module pulls in, transitively, must be plain handoff/env code.
  const seen = new Set()
  const walk = (relative) => {
    if (seen.has(relative)) return
    seen.add(relative)
    for (const statement of parse(relative).statements) {
      if (!ts.isImportDeclaration(statement)) continue
      const name = statement.moduleSpecifier.text
      assert.ok(name.startsWith('@/') || name.startsWith('.'), relative + ' imports package ' + name)
      const base = name.startsWith('@/') ? path.join(src, name.slice(2)) : path.resolve(path.dirname(path.join(root, relative)), name)
      walk(path.relative(root, base + '.ts'))
    }
  }
  walk('src/app/handoffCapture.ts')
  assert.deepEqual([...seen].sort(), [
    'src/app/handoffCapture.ts',
    'src/features/handoff/lib/handoffLink.ts',
    'src/features/handoff/lib/handoffPending.ts',
    'src/shared/lib/auth/signOutCleanup.ts',
    'src/shared/lib/config/env.ts',
  ])
})

test('the capture module strips the fragment only when the flag is on', () => {
  for (const flag of [false, true]) {
    const target = fakeWindow(handoffUrl)
    harness({ stubs: { '@/shared/lib/config/env': envStub(flag) }, globals: { window: target } }).load('src/app/handoffCapture.ts')
    assert.deepEqual(target.replaced.map((entry) => entry.next), flag ? ['/handoff'] : [])
    assert.equal(target.sessionStorage.values.size, flag ? 1 : 0)
  }
})

test('flag off: the staging route inventory has no /handoff route', async () => {
  const { default: paths } = await import('../workers/staging-web/routes.generated.js')
  assert.ok(!paths.includes('/handoff'))
  assert.doesNotMatch(fs.readFileSync(path.join(src, 'app/routes/AppRoutes.tsx'), 'utf8'), /path="\/handoff"/)
})

function renderListingRow(props) {
  const h = harness({ stubs: {
    // `react` and `ConfirmDialog` are only needed once ListingRow gains the release-2 remove confirmation;
    // unused stubs are harmless, so this renders the row with or without it.
    react: { useState: (initial) => [initial, () => {}] },
    'lucide-react': { QrCode: 'QrCode' },
    '@/shared/ui/button/Button': { Button: 'Button' },
    '@/shared/ui/item/ItemRowCard': { ItemRowCard: 'ItemRowCard' },
    '@/shared/ui/modal/ConfirmDialog': { ConfirmDialog: 'ConfirmDialog' },
  } })
  const { ListingRow } = h.load('src/features/listings/ui/components/ListingRow.tsx')
  return JSON.stringify(ListingRow(props))
}

test('flag off: ListingRow renders exactly as before when no handoff props are passed', () => {
  const item = { id: 'item-1', title: 'Chair', status: 'Claimed', pickupOption: 'exchange', category: 'Furniture', condition: 'Good',
    meta: 'meta', imageUrl: null, qrCode: null, rawStatus: 'claimed', claimStatus: 'approved', claims: [] }
  const base = { item, removingId: null, onOpenActive() {}, onOpenDetails() {}, onRemove() {} }
  assert.doesNotMatch(renderListingRow(base), /Show handoff code/)
  assert.equal(renderListingRow({ ...base, showHandoffAction: false, onShowHandoffCode() {} }), renderListingRow(base))
  assert.match(renderListingRow({ ...base, showHandoffAction: true, onShowHandoffCode() {} }), /Show handoff code/)
})

// ---------------------------------------------------------------- code, link, eligibility

test('typed code is uppercased, filtered to the unambiguous alphabet and capped at 6', () => {
  const { normalizeHandoffCodeInput: normalize, isCompleteHandoffCode: complete, HANDOFF_CODE_ALPHABET } =
    harness().load('src/features/handoff/lib/handoffCode.ts')
  assert.equal(normalize('abc234'), 'ABC234')
  assert.equal(normalize(' ab-c 2-34 '), 'ABC234')
  assert.equal(normalize('ABC2345678'), 'ABC234')
  assert.equal(HANDOFF_CODE_ALPHABET, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789')
  assert.equal(normalize('O0I1'), '')
  for (const confusable of '01IO') assert.ok(!HANDOFF_CODE_ALPHABET.includes(confusable))
  // B3 codes include L.
  assert.equal(normalize('kl-m 234'), 'KLM234')
  assert.equal(complete('KLM234'), true)
  assert.equal(complete('ABC234'), true)
  assert.equal(complete('ABC23'), false)
  assert.equal(complete('abc234'), false)
  assert.equal(complete('ABC2O4'), false)
})

test('only a TruCycle /handoff link with a fragment token is accepted from a scan', () => {
  const { parseHandoffQr } = harness().load('src/features/handoff/lib/handoffLink.ts')
  assert.equal(parseHandoffQr(handoffUrl), token)
  assert.equal(parseHandoffQr('  https://www.trucycle.co.uk/handoff/#' + token + ' '), token)
  assert.equal(parseHandoffQr('https://web-staging.example.test/handoff#' + token, 'https://web-staging.example.test'), token)
  assert.equal(parseHandoffQr('http://localhost:5173/handoff#' + token, 'http://localhost:5173'), token)
  // The same-origin branch still needs http(s).
  assert.equal(parseHandoffQr('ftp://files.example.test/handoff#' + token, 'ftp://files.example.test'), null)
  for (const invalid of [
    'abcdef12-1234-1234-1234-1234567890ab',
    'https://trucycle.co.uk/items/abcdef12-1234-1234-1234-1234567890ab',
    'http://trucycle.co.uk/handoff#' + token,
    'https://trucycle.co.uk:8443/handoff#' + token,
    'https://evil.example/handoff#' + token,
    'https://trucycle.co.uk.evil.example/handoff#' + token,
    'https://trucycle.co.uk@evil.example/handoff#' + token,
    'https://user@trucycle.co.uk/handoff#' + token,
    'https://trucycle.co.uk/handoff?token=' + token,
    'https://trucycle.co.uk/handoff?x=1#' + token,
    'https://trucycle.co.uk/handoff',
    'https://trucycle.co.uk/handoff#short',
    'https://trucycle.co.uk/handoff#' + token + '<script>',
    'https://trucycle.co.uk/handoff#' + token + 'x',
    'https://trucycle.co.uk/handoff#' + token.slice(1) + '.',
    'https://trucycle.co.uk/other#' + token,
    'not a url',
    '',
  ]) assert.equal(parseHandoffQr(invalid, 'https://web-staging.example.test'), null, invalid)
})

test('handoff actions need an approved claim on an exchange item; donate items are excluded', () => {
  const { canShowHandoffCode, canScanToCollect } = harness().load('src/features/handoff/lib/handoffEligibility.ts')
  const listing = (pickupOption, claimStatus, claims = []) => ({ pickupOption, claimStatus, claims })
  assert.equal(canShowHandoffCode(listing('exchange', 'approved')), true)
  assert.equal(canShowHandoffCode(listing('Exchange', null, [{ status: 'APPROVED' }])), true)
  // Donate items keep the shop drop-off QR; B3 binds their tokens to the shop.
  assert.equal(canShowHandoffCode(listing('donate', 'approved', [{ status: 'approved' }])), false)
  assert.equal(canShowHandoffCode(listing('donor', 'approved')), false)
  assert.equal(canShowHandoffCode(listing('exchange', 'pending_approval', [{ status: 'pending_approval' }])), false)
  assert.equal(canShowHandoffCode(listing('exchange', 'complete')), false)
  assert.equal(canShowHandoffCode(listing('recycle', 'approved')), false)
  const claim = (claimStatus, pickupOption) => ({ claimStatus, item: { pickupOption } })
  assert.equal(canScanToCollect(claim('approved', 'exchange')), true)
  assert.equal(canScanToCollect(claim('approved', 'donate')), false)
  assert.equal(canScanToCollect(claim('approved', 'donor')), false)
  assert.equal(canScanToCollect(claim('pending_approval', 'exchange')), false)
  assert.equal(canScanToCollect(claim('completed', 'donate')), false)
})

// ---------------------------------------------------------------- token capture & storage

function fakeWindow(href, storage = new MemoryStorage()) {
  const url = new URL(href)
  const replaced = []
  return {
    replaced,
    sessionStorage: storage,
    location: { pathname: url.pathname, search: url.search, hash: url.hash },
    history: { state: { idx: 0 }, replaceState: (state, unused, next) => replaced.push({ state, next }) },
  }
}

test('the token moves from the fragment to sessionStorage and the fragment is stripped', () => {
  const pending = harness().load('src/features/handoff/lib/handoffPending.ts')
  const target = fakeWindow(handoffUrl)
  assert.equal(pending.captureHandoffTokenFromLocation(target), true)
  assert.deepEqual(target.replaced.map((entry) => entry.next), ['/handoff'])
  assert.equal(target.replaced[0].state.idx, 0)
  assert.equal(pending.readPendingHandoffToken(target.sessionStorage), token)
  pending.clearPendingHandoffToken(target.sessionStorage)
  assert.equal(pending.readPendingHandoffToken(target.sessionStorage), null)
})

test('capture ignores other routes, strips bad fragments and survives blocked storage', () => {
  const pending = harness().load('src/features/handoff/lib/handoffPending.ts')
  const other = fakeWindow('https://trucycle.co.uk/collected#' + token)
  assert.equal(pending.captureHandoffTokenFromLocation(other), false)
  assert.deepEqual(other.replaced, [])
  const bad = fakeWindow('https://trucycle.co.uk/handoff#<bad>')
  assert.equal(pending.captureHandoffTokenFromLocation(bad), false)
  assert.deepEqual(bad.replaced.map((entry) => entry.next), ['/handoff'])
  assert.equal(bad.sessionStorage.values.size, 0)
  const blocked = new MemoryStorage(); blocked.fault = () => true
  const locked = fakeWindow(handoffUrl, blocked)
  assert.equal(pending.captureHandoffTokenFromLocation(locked), false)
  assert.deepEqual(locked.replaced.map((entry) => entry.next), ['/handoff'])
  assert.equal(pending.readPendingHandoffToken(blocked), null)
})

test('a pending token lives as long as the longest server token (1 hour) and malformed records are dropped', () => {
  const pending = harness().load('src/features/handoff/lib/handoffPending.ts')
  // B3 caps HANDOFF_TOKEN_TTL_SECONDS at 3600; the local copy must never expire first.
  assert.equal(pending.PENDING_HANDOFF_MAX_AGE_MS, 3_600_000)
  const storage = new MemoryStorage()
  assert.equal(pending.savePendingHandoffToken(token, storage, 1_000), true)
  assert.equal(pending.readPendingHandoffToken(storage, 1_000 + 59 * 60_000), token)
  assert.equal(pending.readPendingHandoffToken(storage, 1_000 + 60 * 60_000), null)
  assert.equal(storage.values.size, 0)
  storage.setItem('tc_handoff_pending', '{"token":"x y z","savedAt":1}')
  assert.equal(pending.readPendingHandoffToken(storage, 2), null)
  assert.equal(pending.savePendingHandoffToken('not a token!', storage), false)
})

// ---------------------------------------------------------------- errors & copy

function apiHarness(flag = true) {
  const local = new MemoryStorage()
  const session = new MemoryStorage()
  const h = harness({
    stubs: { '@/shared/lib/config/env': envStub(flag) },
    globals: { window: { localStorage: local, sessionStorage: session, atob } },
  })
  return h
}

test('every API outcome maps to a screen, and only an uncoded 404 means unavailable', () => {
  const h = apiHarness()
  const { classifyHandoffError: classify, HandoffResponseError } = h.load('src/features/handoff/lib/handoffErrors.ts')
  const { ApiError } = h.load('src/shared/types/network.ts')
  const { ActionRetryRequiredError, RequestTimeoutError } = h.load('src/shared/lib/api/client.ts')
  const cases = [
    [new ApiError('x', 400, 'INVALID_REQUEST'), 'invalid-request'],
    [new ApiError('x', 401), 'signed-out'],
    [new ApiError('x', 403, 'WRONG_ACCOUNT'), 'wrong-account'],
    [new ApiError('x', 403, 'WRONG_ACCOUNT'), 'wrong-account'],
    [new ApiError('x', 403), 'wrong-account'],
    [new ApiError('x', 404, 'NOT_FOUND'), 'not-found'],
    [new ApiError('x', 404, 'SOMETHING_ELSE'), 'not-found'],
    [new ApiError('Cannot POST /handoff/complete', 404), 'unavailable'],
    [new ApiError('x', 409, 'CONFLICT'), 'conflict'],
    [new ApiError('x', 409, 'CLAIM_NOT_APPROVED'), 'conflict'],
    [new ApiError('x', 409, 'SHOP_UNAVAILABLE'), 'conflict'],
    [new ApiError('x', 409, 'CLAIM_CONFLICT'), 'conflict'],
    [new ApiError('x', 429, 'TOO_MANY_ATTEMPTS'), 'rate-limited'],
    [new ApiError('x', 410, 'EXPIRED_OR_USED'), 'expired-or-used'],
    [new ApiError('x', 429), 'rate-limited'],
    [new ApiError('x', 500), 'error'],
    [new ActionRetryRequiredError(), 'retry'],
    [new RequestTimeoutError(), 'timeout'],
    [new HandoffResponseError(), 'invalid-response'],
    [new Error('boom'), 'error'],
    ['string', 'error'],
  ]
  for (const [error, expected] of cases) assert.equal(classify(error), expected, String(error?.statusCode ?? error))
})

test('no screen shows a status code, JSON or raw error text', () => {
  const { handoffFailureMessage } = harness().load('src/features/handoff/lib/handoffCopy.ts')
  const failures = ['unavailable', 'invalid-request', 'signed-out', 'wrong-account', 'expired-or-used', 'not-found', 'conflict', 'rate-limited', 'retry', 'timeout', 'invalid-response', 'error']
  for (const context of ['donor', 'collector']) {
    for (const failure of failures) {
      for (const afterUncertainAttempt of [false, true]) {
        const message = handoffFailureMessage(failure, context, { afterUncertainAttempt })
        assert.ok(message.title && message.body)
        assert.doesNotMatch(message.title + message.body, /\b[45]\d\d\b|[{}]|WRONG_ACCOUNT|EXPIRED_OR_USED|NOT_FOUND|status/i)
      }
    }
  }
  assert.match(handoffFailureMessage('wrong-account', 'collector').body, /sign out/i)
  assert.match(handoffFailureMessage('expired-or-used', 'collector').body, /new code/i)
  assert.match(handoffFailureMessage('expired-or-used', 'collector', { afterUncertainAttempt: true }).title, /may already be complete/)
})

test('outcomes that are not errors use the neutral tone', () => {
  const { handoffFailureMessage } = harness().load('src/features/handoff/lib/handoffCopy.ts')
  const tone = (failure, context, afterUncertainAttempt = false) => handoffFailureMessage(failure, context, { afterUncertainAttempt }).tone
  for (const context of ['donor', 'collector']) {
    assert.equal(tone('unavailable', context), 'neutral')
    assert.equal(tone('retry', context), 'neutral')
    for (const failure of ['invalid-request', 'wrong-account', 'not-found', 'conflict', 'rate-limited', 'error']) assert.equal(tone(failure, context), undefined)
  }
  assert.equal(tone('expired-or-used', 'collector', true), 'neutral')
  assert.equal(tone('expired-or-used', 'collector', false), undefined)
  assert.equal(tone('timeout', 'collector'), 'neutral')
  assert.equal(tone('timeout', 'donor'), undefined)
})

test('countdown formatting', () => {
  const { formatHandoffCountdown } = harness().load('src/features/handoff/lib/handoffCopy.ts')
  assert.equal(formatHandoffCountdown(300_000), '5:00')
  assert.equal(formatHandoffCountdown(61_001), '1:02')
  assert.equal(formatHandoffCountdown(999), '0:01')
  assert.equal(formatHandoffCountdown(-5_000), '0:00')
})

// ---------------------------------------------------------------- API contract

test('POST /handoff/tokens sends the item id and returns the link, code and expiry', async () => {
  const h = apiHarness()
  const api = h.load('src/features/handoff/api/handoffApi.ts')
  const calls = []
  h.transport(async (url, init) => {
    calls.push({ url, method: init.method, body: JSON.parse(init.body) })
    return response(201, { token, code: 'abc234', url: handoffUrl, expires_at: '2026-12-02T10:05:00.000Z' })
  })
  const result = await api.createHandoffToken('item-1')
  assert.deepEqual(calls, [{ url: 'https://synthetic.invalid/handoff/tokens', method: 'POST', body: { item_id: 'item-1' } }])
  assert.deepEqual({ ...result }, { token, code: 'ABC234', url: handoffUrl, expiresAt: '2026-12-02T10:05:00.000Z' })
})

test('a token response whose QR would not be the handoff link is refused', async () => {
  const h = apiHarness()
  const api = h.load('src/features/handoff/api/handoffApi.ts')
  const valid = { token, code: 'ABC234', url: handoffUrl, expires_at: '2026-12-02T10:05:00.000Z' }
  for (const broken of [
    { ...valid, url: 'item-1' },
    { ...valid, url: 'https://trucycle.co.uk/items/item-1' },
    { ...valid, url: 'https://trucycle.co.uk/handoff#another_token_value' },
    { ...valid, code: 'AB#234' },
    { ...valid, code: 'ABC23' },
    { ...valid, expires_at: 'soon' },
    { status: 'success', data: null },
  ]) {
    h.transport(async () => response(201, broken))
    await assert.rejects(api.createHandoffToken('item-1'), { name: 'HandoffResponseError' })
  }
  h.transport(async () => response(201, { status: 'success', message: 'ok', data: valid }))
  assert.equal((await api.createHandoffToken('item-1')).token, token)
  // Codes must use the shared (B3) alphabet: L is fine, O is not.
  h.transport(async () => response(201, { ...valid, code: 'abc2l4' }))
  assert.equal((await api.createHandoffToken('item-1')).code, 'ABC2L4')
  h.transport(async () => response(201, { ...valid, code: 'ABC2O4' }))
  await assert.rejects(api.createHandoffToken('item-1'), { name: 'HandoffResponseError' })
})

test('POST /handoff/complete sends {token} or {item_id, code} and shares a double submit', async () => {
  const h = apiHarness()
  const api = h.load('src/features/handoff/api/handoffApi.ts')
  const bodies = []
  let release
  const held = new Promise((resolve) => { release = resolve })
  h.transport(async (url, init) => {
    assert.equal(url, 'https://synthetic.invalid/handoff/complete')
    bodies.push(JSON.parse(init.body))
    await held
    return response(200, { status: 'completed', item_id: 'item-1', claim_id: 'claim-1', completed_at: '2026-12-02T10:00:00.000Z', method: 'qr' })
  })
  const first = api.completeHandoff({ token })
  const second = api.completeHandoff({ token })
  assert.equal(first, second)
  release()
  assert.deepEqual({ ...(await first) }, { itemId: 'item-1', claimId: 'claim-1', completedAt: '2026-12-02T10:00:00.000Z', method: 'qr' })
  assert.deepEqual(bodies, [{ token }])
  h.transport(async (url, init) => {
    bodies.push(JSON.parse(init.body))
    return response(200, { status: 'completed', item_id: 'item-1', claim_id: 'claim-1', completed_at: '2026-12-02T10:00:00.000Z', method: 'code' })
  })
  assert.equal((await api.completeHandoff({ itemId: 'item-1', code: 'ABC234' })).method, 'code')
  assert.deepEqual(bodies[1], { item_id: 'item-1', code: 'ABC234' })
})

test('error bodies keep their code; a route-missing 404 hides the feature, NOT_FOUND does not', async () => {
  const h = apiHarness()
  const api = h.load('src/features/handoff/api/handoffApi.ts')
  const availability = h.load('src/features/handoff/lib/handoffAvailability.ts')
  h.transport(async () => response(403, { code: 'WRONG_ACCOUNT', message: 'Wrong account' }))
  await assert.rejects(api.completeHandoff({ token }), (error) => error.statusCode === 403 && error.code === 'WRONG_ACCOUNT')
  for (const code of ['NOT_FOUND', 'ITEM_NOT_FOUND']) {
    h.transport(async () => response(404, { status: 'error', code, message: 'Not found', data: null }))
    await assert.rejects(api.completeHandoff({ itemId: 'item-1', code: 'ABC234' }), { statusCode: 404, code })
    await assert.rejects(api.createHandoffToken('item-1'), { statusCode: 404, code })
  }
  assert.equal(availability.isHandoffV2Enabled(), true)
  h.transport(async () => response(404, { status: 'error', message: 'Cannot POST /handoff/tokens', data: null }))
  await assert.rejects(api.createHandoffToken('item-1'), { statusCode: 404 })
  assert.equal(availability.isHandoffV2Enabled(), false)
})

// ---------------------------------------------------------------- QR rendering

function decodeMatrix(matrix, scale = 4) {
  const border = 4
  const size = (matrix.length + border * 2) * scale
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255)
  matrix.forEach((row, y) => row.forEach((dark, x) => {
    if (!dark) return
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const index = (((y + border) * scale + dy) * size + (x + border) * scale + dx) * 4
      pixels[index] = pixels[index + 1] = pixels[index + 2] = 0
    }
  }))
  return jsQR(pixels, size, size)?.data ?? null
}

test('the QR encoder round-trips handoff links through the repo scanner decoder', () => {
  const { encodeQr } = harness().load('src/shared/lib/qr/qrEncode.ts')
  const samples = [handoffUrl, 'https://trucycle.co.uk/handoff#' + 'x'.repeat(200), 'a', 'https://web-staging.example.test/handoff#' + token]
  for (const sample of samples) {
    const matrix = encodeQr(sample)
    assert.equal((matrix.length - 17) % 4, 0)
    assert.equal(decodeMatrix(matrix), sample)
  }
})

test('the QR encoder is correct at every version from 1 to 40', () => {
  const { encodeQr } = harness().load('src/shared/lib/qr/qrEncode.ts')
  const seen = new Set()
  let previous = 0
  for (let length = 1; length <= 2331; length += length < 300 ? 3 : 9) {
    const sample = 'h'.repeat(length - 1) + (length % 10)
    const version = (encodeQr(sample).length - 17) / 4
    assert.ok(version >= previous)
    previous = version
    if (seen.has(version)) continue
    seen.add(version)
    assert.equal(decodeMatrix(encodeQr(sample), 3), sample, 'version ' + version)
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: 40 }, (_, i) => i + 1))
  assert.throws(() => encodeQr('x'.repeat(2332)), RangeError)
})

test('the QR image is a local SVG data URL with no external reference', () => {
  const { qrSvgDataUrl, qrSvg } = harness().load('src/shared/lib/qr/qrEncode.ts')
  const dataUrl = qrSvgDataUrl(handoffUrl)
  assert.match(dataUrl, /^data:image\/svg\+xml;charset=utf-8,/)
  const svg = qrSvg(handoffUrl)
  assert.doesNotMatch(svg.replace('http://www.w3.org/2000/svg', ''), /https?:|href/)
  assert.ok(!svg.includes(token))
})

test('the QR encoder matches reference matrices from node-qrcode module for module', () => {
  const { encodeQr } = harness().load('src/shared/lib/qr/qrEncode.ts')
  const { vectors } = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/qr-reference.json'), 'utf8'))
  assert.deepEqual(vectors.map((vector) => vector.version), [1, 2, 5, 7])
  for (const { text, mask, version, rows } of vectors) {
    const matrix = encodeQr(text, { mask })
    assert.equal(matrix.length, version * 4 + 17)
    // Array.from keeps the result in this realm (the module runs in a vm context).
    const actual = Array.from(matrix, (row) => BigInt('0b' + Array.from(row, (dark) => (dark ? '1' : '0')).join('')).toString(16).padStart(Math.ceil(row.length / 4), '0'))
    assert.deepEqual(actual, rows, 'version ' + version + ' mask ' + mask)
  }
})

test('the QR encoder source has no identifier Tailwind would emit as a class', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(src, 'shared/lib/qr/qrEncode.ts'), 'utf8'), /\binvert\b/)
})

// ---------------------------------------------------------------- review follow-ups

test('timeouts, 5xx, unreadable responses and network failures make a later 410 read as "may already be complete"', () => {
  const h = apiHarness()
  const { classifyHandoffError, isUncertainFailure, HandoffResponseError } = h.load('src/features/handoff/lib/handoffErrors.ts')
  const { ApiError } = h.load('src/shared/types/network.ts')
  const { RequestTimeoutError } = h.load('src/shared/lib/api/client.ts')
  for (const error of [new RequestTimeoutError(), new ApiError('x', 502), new HandoffResponseError(), new TypeError('Failed to fetch')]) {
    assert.equal(isUncertainFailure(classifyHandoffError(error)), true, String(error))
  }
  for (const failure of ['wrong-account', 'expired-or-used', 'not-found', 'conflict', 'rate-limited', 'invalid-request', 'unavailable', 'signed-out', 'retry']) {
    assert.equal(isUncertainFailure(failure), false, failure)
  }
  for (const relative of ['src/features/handoff/ui/HandoffPage.tsx', 'src/features/handoff/ui/HandoffScanDialog.tsx']) {
    const source = fs.readFileSync(path.join(root, relative), 'utf8')
    assert.match(source, /if \(isUncertainFailure\(failure\)\) uncertain\.current = true/, relative)
    assert.doesNotMatch(source, /failure === 'timeout'/, relative)
  }
})

test('/handoff never completes on load: a signed-in collector must tap to confirm first', () => {
  const { handoffPageScreen: screen, shouldSendHandoff: send } = harness().load('src/features/handoff/lib/handoffPageState.ts')
  const base = { isBootstrapping: false, isSessionUnavailable: false, isEnabled: true, hasToken: true, isAuthenticated: true, confirmed: false, outcome: { phase: 'pending' } }
  assert.equal(screen(base), 'confirm')
  assert.equal(send(base), false)
  assert.equal(screen({ ...base, confirmed: true }), 'completing')
  assert.equal(send({ ...base, confirmed: true }), true)
  assert.equal(screen({ ...base, isAuthenticated: false }), 'sign-in')
  assert.equal(send({ ...base, isAuthenticated: false, confirmed: true }), false)
  assert.equal(screen({ ...base, hasToken: false }), 'no-token')
  assert.equal(screen({ ...base, isEnabled: false }), 'unavailable')
  assert.equal(screen({ ...base, isBootstrapping: true, confirmed: true }), 'checking-session')
  assert.equal(send({ ...base, isBootstrapping: true, confirmed: true }), false)
  assert.equal(screen({ ...base, hasToken: false, outcome: { phase: 'completed' } }), 'completed')
  const failed = (failure) => ({ ...base, confirmed: true, outcome: { phase: 'failed', failure, afterUncertainAttempt: false } })
  assert.equal(screen(failed('expired-or-used')), 'failed')
  assert.equal(send(failed('expired-or-used')), false)
  assert.equal(screen(failed('signed-out')), 'completing')
  assert.equal(send(failed('signed-out')), false)
  const page = fs.readFileSync(path.join(src, 'features/handoff/ui/HandoffPage.tsx'), 'utf8')
  assert.match(page, /const sendNow = shouldSendHandoff\(pageInput\)/)
  assert.match(page, /if \(!token \|\| !sendNow \|\| settled\.current\) return/)
  assert.match(page, /I’ve received the item/)
})

test('after sign-up or sign-in lands on the dashboard, a pending handoff resumes at /handoff', () => {
  const load = (flag, stored) => {
    const storage = new MemoryStorage()
    const h = harness({ stubs: { '@/shared/lib/config/env': envStub(flag) }, globals: { window: { sessionStorage: storage } } })
    if (stored) h.load('src/features/handoff/lib/handoffPending.ts').savePendingHandoffToken(token, storage)
    return h.load('src/features/handoff/lib/handoffReturn.ts').withPendingHandoff
  }
  assert.equal(load(true, true)('/dashboard'), '/handoff')
  assert.equal(load(true, false)('/dashboard'), '/dashboard')
  assert.equal(load(true, true)('/messages'), '/messages')
  assert.equal(load(false, true)('/dashboard'), '/dashboard')
  const login = fs.readFileSync(path.join(src, 'features/auth/ui/LoginPage.tsx'), 'utf8')
  assert.match(login, /const redirectTo = withPendingHandoff\(authReturnPath\(location\.state\)\)/)
  const signup = fs.readFileSync(path.join(src, 'features/auth/ui/SignupPage.tsx'), 'utf8')
  assert.match(signup, /const redirectTo = withPendingHandoff\('\/dashboard'\)/)
  assert.match(signup, /useGoogleOneTap\(\{ redirectTo, context: 'signup' \}\)/)
  assert.match(signup, /<GoogleSignInButton redirectTo=\{redirectTo\}/)
  assert.doesNotMatch(signup, /redirectTo="\/dashboard"/)
})

// ---------------------------------------------------------------- sign-out on a shared tab

test('a normal sign-out clears the pending handoff; the wrong-account sign-out keeps it once', () => {
  const storage = new MemoryStorage()
  const h = harness({ stubs: { '@/shared/lib/config/env': envStub(true) }, globals: { window: fakeWindow('https://trucycle.co.uk/collected', storage) } })
  h.load('src/app/handoffCapture.ts')
  const pending = h.load('src/features/handoff/lib/handoffPending.ts')
  const { runSignOutCleanup } = h.load('src/shared/lib/auth/signOutCleanup.ts')
  pending.savePendingHandoffToken(token, storage)
  runSignOutCleanup()
  assert.equal(pending.readPendingHandoffToken(storage), null)
  pending.savePendingHandoffToken(token, storage)
  pending.keepPendingHandoffOnNextSignOut()
  runSignOutCleanup()
  assert.equal(pending.readPendingHandoffToken(storage), token)
  // The exemption is used up: the next normal sign-out clears it.
  runSignOutCleanup()
  assert.equal(pending.readPendingHandoffToken(storage), null)
})

test('flag off: sign-out registers no handoff cleanup', () => {
  const storage = new MemoryStorage()
  const h = harness({ stubs: { '@/shared/lib/config/env': envStub(false) }, globals: { window: fakeWindow('https://trucycle.co.uk/collected', storage) } })
  h.load('src/app/handoffCapture.ts')
  storage.setItem('tc_handoff_pending', 'untouched')
  h.load('src/shared/lib/auth/signOutCleanup.ts').runSignOutCleanup()
  assert.equal(storage.getItem('tc_handoff_pending'), 'untouched')
})

test('sign-out cleanup survives a failing task, and logout runs it', () => {
  const { onSignOut, runSignOutCleanup } = harness().load('src/shared/lib/auth/signOutCleanup.ts')
  const ran = []
  onSignOut(() => { throw Error('blocked storage') })
  const stop = onSignOut(() => ran.push('b'))
  runSignOutCleanup()
  stop()
  runSignOutCleanup()
  assert.deepEqual(ran, ['b'])
  const context = fs.readFileSync(path.join(src, 'shared/context/AuthSessionContext.tsx'), 'utf8')
  const logout = context.slice(context.indexOf('const logout = useCallback'))
  assert.match(logout.slice(0, logout.indexOf('}, [')), /runSignOutCleanup\(\)/)
})

test('only the wrong-account and session-ended sign-outs keep the pending handoff', () => {
  const page = fs.readFileSync(path.join(src, 'features/handoff/ui/HandoffPage.tsx'), 'utf8')
  assert.match(page, /onClick=\{\(\) => \{ keepPendingHandoffOnNextSignOut\(\); void logout\(\) \}\}>Sign out and switch account/)
  assert.match(page, /if \(failure === 'signed-out'\) \{ keepPendingHandoffOnNextSignOut\(\); void logout\(\) \}/)
  assert.equal(page.match(/void logout\(\)/g).length, 2)
})
