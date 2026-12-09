import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

const load = createLoader()
const { isInactiveAccountError } = load('src/features/auth/lib/loginRecovery.ts')
const { ApiError } = load('src/shared/types/network.ts')

test('detects inactive-account 401 errors and ignores other failures', () => {
  assert.equal(isInactiveAccountError(new ApiError('User is not active', 401)), true)
  assert.equal(isInactiveAccountError(new ApiError('Account is NOT ACTIVE yet', 401)), true)
  assert.equal(isInactiveAccountError(new ApiError('Invalid credentials', 401)), false)
  assert.equal(isInactiveAccountError(new ApiError('User is not active', 500)), false)
  assert.equal(isInactiveAccountError(new Error('User is not active')), false)
})

test('LoginPage surfaces inline verification resend when login hits an inactive account', () => {
  const source = readSource('src/features/auth/ui/LoginPage.tsx')
  assert.match(source, /isInactiveAccountError\(/)
  assert.match(source, /resendVerificationEmail\(inactiveEmail\)/)
  assert.match(source, /Send a new verification email to/)
})
