import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import test from 'node:test'

// refreshStoredUser re-reads /auth/me after a profile change. These tests change the session while that
// request is in flight and check the late answer never overwrites the newer session.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(path.join(root, 'package.json'))
const ts = require('typescript')
class MemoryStorage {
  values = new Map()
  getItem(key) { return this.values.get(key) ?? null }
  setItem(key, value) { this.values.set(key, value) }
  removeItem(key) { this.values.delete(key) }
}
const deferred = () => { let resolve; const promise = new Promise((yes) => { resolve = yes }); return { promise, resolve } }
const token = (id, seconds = 3600) => 'synthetic.' + Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + seconds })).toString('base64url') + '.unsigned'
const account = (id = 'owner-a', seconds = 3600) => ({ user: { id, email: id + '@example.test', firstName: 'Synthetic', lastName: 'Member', postcode: 'AB1 2CD' }, tokens: { accessToken: token(id, seconds), refreshToken: token(id, 86400 + seconds) } })

function fixture() {
  const stores = { local: new MemoryStorage(), session: new MemoryStorage() }
  const cache = new Map()
  const context = vm.createContext({ window: { localStorage: stores.local, sessionStorage: stores.session, atob }, Error, TypeError, Date, Promise, JSON })
  function load(file) {
    file = path.resolve(file)
    if (cache.has(file)) return cache.get(file)
    const exports = {}; cache.set(file, exports)
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    const importModule = (name) => {
      const resolved = name.startsWith('@/') ? path.join(root, 'src', name.slice(2)) : path.resolve(path.dirname(file), name)
      if (!resolved.startsWith(path.join(root, 'src') + path.sep)) throw Error('Unexpected import')
      return load(resolved + '.ts')
    }
    vm.runInContext('(function(exports, require) {' + code + '\n})', context, { filename: file })(exports, importModule)
    return exports
  }
  const session = load(path.join(root, 'src/shared/lib/auth/session.ts'))
  const refresh = load(path.join(root, 'src/shared/lib/auth/refreshUser.ts'))
  const save = (value = account()) => session.storeSession({ ...value, persistMode: 'session', keepRefreshToken: true })
  return { session, refresh, save }
}
const updated = (id = 'owner-a') => ({ ...account(id).user, postcode: 'ZZ9 9ZZ' })

test('a refreshed user is stored when the session is unchanged', async () => {
  const f = fixture(); f.save()
  const result = await f.refresh.refreshStoredUser(async () => updated())
  assert.equal(result.postcode, 'ZZ9 9ZZ')
  assert.equal(f.session.getStoredUser().postcode, 'ZZ9 9ZZ')
})
test('no request is made without a stored session', async () => {
  const f = fixture(); let calls = 0
  assert.equal(await f.refresh.refreshStoredUser(async () => { calls += 1; return updated() }), null)
  assert.equal(calls, 0)
})
test('signing out while /auth/me is in flight leaves the user signed out', async () => {
  const f = fixture(); f.save(); const reply = deferred()
  const pending = f.refresh.refreshStoredUser(() => reply.promise)
  f.session.invalidateSessionOperations(); f.session.clearSession()
  reply.resolve(updated())
  assert.equal(await pending, null)
  assert.equal(f.session.getStoredSession(), null)
})
test('switching to another account while /auth/me is in flight keeps the new account', async () => {
  const f = fixture(); f.save(); const reply = deferred()
  const pending = f.refresh.refreshStoredUser(() => reply.promise)
  f.save(account('owner-b'))
  reply.resolve(updated('owner-a'))
  assert.equal(await pending, null)
  assert.equal(f.session.getStoredUser().id, 'owner-b')
  assert.equal(f.session.getStoredUser().postcode, 'AB1 2CD')
})
test('signing in again as the same member while /auth/me is in flight keeps the newer session', async () => {
  const f = fixture(); f.save(); const reply = deferred()
  const pending = f.refresh.refreshStoredUser(() => reply.promise)
  f.session.invalidateSessionOperations(); f.session.clearSession(); f.save(account('owner-a', 7200))
  reply.resolve(updated('owner-a'))
  assert.equal(await pending, null)
  assert.equal(f.session.getStoredUser().postcode, 'AB1 2CD')
})
test('an /auth/me answer for a different member is ignored', async () => {
  const f = fixture(); f.save()
  assert.equal(await f.refresh.refreshStoredUser(async () => updated('owner-b')), null)
  assert.equal(f.session.getStoredUser().id, 'owner-a')
})
