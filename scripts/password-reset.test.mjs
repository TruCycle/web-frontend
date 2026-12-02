import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

let requests = []
const load = createLoader({
  '@/shared/lib/api/client': { apiRequest: async (...args) => { requests.push(args); return { status: 'success', data: null } } },
})
const reset = () => load('src/features/auth/lib/passwordReset.ts')
const { ApiError } = load('src/shared/types/network.ts')
const exact = 'That code is wrong or has expired. Request a new code.'

test('a rejected or expired code shows exactly one plain message', () => {
  assert.equal(reset().RESET_CODE_REJECTED_MESSAGE, exact)
  assert.equal(reset().passwordResetFailureMessage(new ApiError('Invalid or expired OTP', 401)), exact)
  assert.equal(reset().passwordResetFailureMessage(new ApiError('Sign in again to continue.', 401)), exact)
})

test('other failures never reuse the code message', () => {
  assert.notEqual(reset().passwordResetFailureMessage(new ApiError('Too many attempts', 429)), exact)
  assert.notEqual(reset().passwordResetFailureMessage(new Error('offline')), exact)
})

test('code and new password are validated together before one submit', () => {
  const { validatePasswordReset } = reset()
  const ok = { digits: ['1', '2', '3', '4', '5', '6'], password: 'longenough', confirmPassword: 'longenough' }
  assert.deepEqual({ ...validatePasswordReset(ok) }, { code: '123456', error: null })
  assert.match(validatePasswordReset({ ...ok, digits: ['1', '2', '3', '', '5', '6'] }).error, /6-digit code/)
  assert.match(validatePasswordReset({ ...ok, password: 'short', confirmPassword: 'short' }).error, /8 characters/)
  assert.match(validatePasswordReset({ ...ok, confirmPassword: 'different1' }).error, /match/)
})

test('reset sends code and new password in a single request', async () => {
  requests = []
  await load('src/features/auth/api/authApi.ts').resetPassword({ email: 'member@example.test', otp: '123456', newPassword: 'longenough' })
  assert.equal(requests.length, 1)
  assert.equal(requests[0][0], '/auth/reset-password')
  assert.equal(requests[0][1].method, 'POST')
  assert.equal(requests[0][1].skipSessionRecovery, true)
  assert.deepEqual({ ...requests[0][1].body }, { email: 'member@example.test', otp: '123456', new_password: 'longenough' })
})

test('the reset page has no separate code-check step', () => {
  const source = readSource('src/features/auth/ui/PasswordResetPage.tsx')
  assert.doesNotMatch(source, /'otp'\s*\|\s*'password'|setResetStep\('password'\)|Press Continue to verify/)
  assert.match(source, /passwordResetFailureMessage/)
  assert.match(source, /Request a new code/)
})
