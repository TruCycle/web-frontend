import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import test from 'node:test'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(path.join(root, 'package.json'))('typescript')
let response
function load(relative) {
  const file = path.join(root, relative), exports = {}
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports, URLSearchParams, Error,
    require(name) {
      if (name === '@/shared/lib/analytics/posthogAnalytics') return { beginInvestorAction: () => () => {} }
      if (name === '@/shared/lib/api/client') return { apiRequest: async () => response }
      if (!name.startsWith('@/shared/')) throw Error('Unexpected import: ' + name)
      return load('src/' + name.slice(2) + '.ts')
    },
  })
  return exports
}

const PRIVATE = /Zzlastname|zz\.collector\.private@example\.test/
const person = (fields = {}) => ({ id: 'user-1', firstName: 'Jane', lastName: 'Zzlastname', email: 'zz.collector.private@example.test', ...fields })

test('shared helper shows the first name only, else Community member', () => {
  const { publicFirstName, COMMUNITY_MEMBER_LABEL } = load('src/shared/utils/publicName.ts')
  assert.equal(COMMUNITY_MEMBER_LABEL, 'Community member')
  assert.equal(publicFirstName(person()), 'Jane')
  assert.equal(publicFirstName({ first_name: ' Jane ', last_name: 'Zzlastname' }), 'Jane')
  for (const value of [null, undefined, {}, { firstName: '  ', lastName: 'Zzlastname' }, { lastName: 'Zzlastname', email: 'zz.collector.private@example.test' }]) {
    assert.equal(publicFirstName(value), 'Community member')
  }
})

test('donor listings never show a collector last name or email', async () => {
  const api = load('src/features/listings/api/listingsApi.ts')
  response = { data: { items: [{ id: 'item-1', title: 'Chair', status: 'active', claims: [
    { id: 'claim-1', status: 'pending_approval', collector: person() },
    { id: 'claim-2', status: 'pending_approval', collector: person({ id: 'user-2', firstName: null }) },
  ] }] } }
  const result = await api.fetchDonorListings()
  const names = result.items[0].claims.map((claim) => claim.collector.name)
  assert.deepEqual([...names].sort(), ['Community member', 'Jane'])
  assert.doesNotMatch(JSON.stringify(result), PRIVATE)
})

test('browse items never show a donor last name or email', async () => {
  const api = load('src/features/items/api/itemsApi.ts')
  response = { data: [{ id: 'item-1', title: 'Chair', owner: person() }, { id: 'item-2', title: 'Desk', owner: person({ firstName: '' }) }] }
  const items = await api.fetchBrowseItems()
  assert.deepEqual([...items.map((item) => item.ownerName)], ['Jane', 'Community member'])
  assert.doesNotMatch(JSON.stringify(items), PRIVATE)
})

test('partner items never show a collector last name or email', async () => {
  const api = load('src/features/partner/api/partnerApi.ts')
  response = { data: { items: [{ id: 'item-1', title: 'Chair', claim: { status: 'approved', collector: person({ firstName: undefined, first_name: 'Jane', last_name: 'Zzlastname' }) } }] } }
  const result = await api.fetchPartnerItems()
  assert.equal(result.items[0].collectorName, 'Jane')
  assert.doesNotMatch(JSON.stringify(result), PRIVATE)
})

test('a blank firstName still falls back to first_name', () => {
  const { publicFirstName } = load('src/shared/utils/publicName.ts')
  assert.equal(publicFirstName({ firstName: '', first_name: 'Jane', lastName: 'Zzlastname' }), 'Jane')
  assert.equal(publicFirstName({ firstName: '   ', first_name: ' Jane ' }), 'Jane')
  assert.equal(publicFirstName({ firstName: 42, first_name: 'Jane' }), 'Jane')
  assert.equal(publicFirstName({ firstName: '', first_name: '' }), 'Community member')
})

test('messaging shows other members through the shared helper, never a last name', () => {
  for (const file of ['src/features/messaging/ui/MessagingPage.tsx', 'src/features/messaging/hooks/useMessageAlerts.ts']) {
    const source = fs.readFileSync(path.join(root, file), 'utf8')
    assert.match(source, /publicFirstName\(/, file)
    assert.doesNotMatch(source, /lastName/, file)
  }
})

test('one fallback label everywhere: no "TruCycle member", "Unknown collector" or "Unknown donor" left', () => {
  const files = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full)
    }
  }
  walk(path.join(root, 'src'))
  const leftovers = files.filter((file) => /TruCycle member|Unknown collector|Unknown donor/.test(fs.readFileSync(file, 'utf8')))
  assert.deepEqual(leftovers.map((file) => path.relative(root, file)), [])
})
