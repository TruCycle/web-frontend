import { ApiError } from '@/shared/types/network'

export const RESET_CODE_REJECTED_MESSAGE = 'That code is wrong or has expired. Request a new code.'
export const RESET_CODE_LENGTH = 6
export const RESET_PASSWORD_MIN_LENGTH = 8

interface PasswordResetInput {
  readonly digits: readonly string[]
  readonly password: string
  readonly confirmPassword: string
}

interface PasswordResetCheck {
  readonly code: string | null
  readonly error: string | null
}

/** Checks the code and the new password together, before the single reset request. */
export function validatePasswordReset({ digits, password, confirmPassword }: PasswordResetInput): PasswordResetCheck {
  const code = digits.join('')
  if (digits.length !== RESET_CODE_LENGTH || !/^\d{6}$/.test(code)) {
    return { code: null, error: 'Enter the 6-digit code from your email.' }
  }
  if (password.length < RESET_PASSWORD_MIN_LENGTH) {
    return { code: null, error: `Your new password needs at least ${RESET_PASSWORD_MIN_LENGTH} characters.` }
  }
  if (password !== confirmPassword) {
    return { code: null, error: 'The two passwords do not match.' }
  }
  return { code, error: null }
}

/** The API answers 401 for a wrong, used or expired code. */
export function passwordResetFailureMessage(error: unknown): string {
  if (error instanceof ApiError && error.statusCode === 401) return RESET_CODE_REJECTED_MESSAGE
  if (error instanceof ApiError && error.message.trim()) return error.message
  return 'Could not reset your password right now. Please try again.'
}

interface ResetFormValues {
  readonly digits: readonly string[]
  readonly password: string
  readonly confirmPassword: string
}

interface ResetFailureOutcome extends ResetFormValues {
  /** Shown under the code inputs. */
  readonly inlineError: string | null
  /** Shown as a toast. */
  readonly toast: string | null
}

/** A rejected code clears only the code and is explained under it; anything else is a toast. */
export function resetFailureOutcome(error: unknown, current: ResetFormValues): ResetFailureOutcome {
  const message = passwordResetFailureMessage(error)
  if (message === RESET_CODE_REJECTED_MESSAGE) {
    return { ...current, digits: current.digits.map(() => ''), inlineError: message, toast: null }
  }
  return { ...current, inlineError: null, toast: message }
}
