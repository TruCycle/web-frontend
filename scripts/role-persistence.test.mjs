import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

class MemoryStorage {
  values = new Map()
  broken = false
  getItem(key) { if (this.broken) throw Error('blocked'); return this.values.get(key) ?? null }
  setItem(key, value) { if (this.broken) throw Error('quota'); this.values.set(key, value) }
}
const load = createLoader()
const roles = () => load('src/shared/lib/role/roleStorage.ts')

class FullStorage extends MemoryStorage {
  removeItem(key) { if (this.broken) throw Error('blocked'); this.values.delete(key) }
}

test('the chosen role is stored per account and restored', () => {
  const { readStoredRole, storeRole, roleStorageKey } = roles()
  const storage = new FullStorage()
  for (const role of ['donor', 'spotter', 'collector']) {
    storeRole(storage, 'account-a', role)
    assert.equal(readStoredRole(storage, 'account-a'), role)
  }
  assert.equal(roleStorageKey('account-a'), 'tc.activeRole:account-a')
})

test('a second account on the same browser does not inherit the first account role', () => {
  const { readStoredRole, storeRole } = roles()
  const storage = new FullStorage()
  storeRole(storage, 'account-a', 'donor')
  assert.equal(readStoredRole(storage, 'account-b'), null)
  storeRole(storage, 'account-b', 'spotter')
  assert.equal(readStoredRole(storage, 'account-a'), 'donor')
})

test('a role saved under the old shared key moves to the first account that signs in', () => {
  const { readStoredRole, ROLE_STORAGE_KEY } = roles()
  const storage = new FullStorage()
  storage.values.set(ROLE_STORAGE_KEY, 'donor')
  assert.equal(readStoredRole(storage, 'account-a'), 'donor')
  assert.equal(storage.values.has(ROLE_STORAGE_KEY), false)
  assert.equal(readStoredRole(storage, 'account-a'), 'donor')
  assert.equal(readStoredRole(storage, 'account-b'), null)
})

test('missing, unknown or unreadable storage falls back to no stored role', () => {
  const { readStoredRole, storeRole, roleStorageKey } = roles()
  const storage = new FullStorage()
  assert.equal(readStoredRole(storage, 'account-a'), null)
  storage.values.set(roleStorageKey('account-a'), 'partner')
  assert.equal(readStoredRole(storage, 'account-a'), null)
  storage.broken = true
  assert.equal(readStoredRole(storage, 'account-a'), null)
  assert.doesNotThrow(() => storeRole(storage, 'account-a', 'donor'))
  assert.equal(readStoredRole(null, 'account-a'), null)
})

test('the old shared key name is unchanged so existing choices can migrate', () => {
  assert.equal(roles().ROLE_STORAGE_KEY, 'tc.activeRole')
})

test('each role has a plain header label', () => {
  const { roleLabel } = roles()
  assert.equal(roleLabel('donor'), 'Donor')
  assert.equal(roleLabel('collector'), 'Collector')
  assert.equal(roleLabel('spotter'), 'Spotter')
})

test('signing out does not reset the role, and the phone header shows it', () => {
  const shell = readSource('src/app/shell/AppShell.tsx')
  assert.doesNotMatch(shell, /setRole\(\s*['"]collector['"]\s*\)/)
  assert.match(shell, /roleLabel\(role\)/)
  const provider = readSource('src/shared/context/UserRoleContext.tsx')
  assert.match(provider, /readStoredRole\(browserStorage\(\), userId\)/)
  assert.match(provider, /useAuthSession/)
})
