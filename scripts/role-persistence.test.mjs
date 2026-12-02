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

test('the chosen role is stored and restored', () => {
  const { readStoredRole, storeRole } = roles()
  const storage = new MemoryStorage()
  for (const role of ['donor', 'spotter', 'collector']) {
    storeRole(storage, role)
    assert.equal(readStoredRole(storage), role)
  }
})

test('missing, unknown or unreadable storage falls back to no stored role', () => {
  const { readStoredRole, storeRole, ROLE_STORAGE_KEY } = roles()
  const storage = new MemoryStorage()
  assert.equal(readStoredRole(storage), null)
  storage.values.set(ROLE_STORAGE_KEY, 'partner')
  assert.equal(readStoredRole(storage), null)
  storage.broken = true
  assert.equal(readStoredRole(storage), null)
  assert.doesNotThrow(() => storeRole(storage, 'donor'))
  assert.equal(readStoredRole(null), null)
})

test('the stored key is unchanged so existing choices survive this release', () => {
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
  assert.match(readSource('src/shared/context/UserRoleContext.tsx'), /readStoredRole/)
})
