import {
  type ClipboardEvent,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthSession } from '@/shared/context/useAuthSession'
import { ApiError } from '@/shared/types/network'
import {
  RESET_PASSWORD_MIN_LENGTH,
  resetFailureOutcome,
  validatePasswordReset,
} from '@/features/auth/lib/passwordReset'
import { classNames } from '@/shared/utils/classNames'
import { useToast } from '@/shared/ui/toast/useToast'
import { PasswordVisibilityIcon } from './components/PasswordVisibilityIcon'
import {
  AuthPageFrame,
  authFieldClassName,
  authInlineMetaClassName,
  authInputClassName,
  authLabelClassName,
  authLoadingSpinnerClassName,
  authPasswordToggleClassName,
  authPrimaryButtonClassName,
} from './components/AuthPageFrame'

interface ResetPasswordValues {
  readonly password: string
  readonly confirmPassword: string
}

const otpLength = 6
const resetRequestMessage = 'If this email can be used to reset a password, check your inbox for a 6-digit code.'

// One step after the email: the code and the new password are sent together.
type ResetStep = 'request' | 'reset'

const initialOtpValues = Array.from({ length: otpLength }, () => '')

const initialResetPasswordValues: ResetPasswordValues = {
  password: '',
  confirmPassword: '',
}

export default function PasswordResetPage() {
  const [email, setEmail] = useState('')
  const [otpValues, setOtpValues] = useState<string[]>(initialOtpValues)
  const [passwordValues, setPasswordValues] = useState(initialResetPasswordValues)
  const [resetStep, setResetStep] = useState<ResetStep>('request')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [isConfirmVisible, setIsConfirmVisible] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [codeError, setCodeError] = useState<string | null>(null)
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([])
  const navigateTimeoutRef = useRef<number | null>(null)
  const { requestPasswordReset, resetPassword } = useAuthSession()
  const { success, error } = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    return () => {
      if (navigateTimeoutRef.current !== null) {
        window.clearTimeout(navigateTimeoutRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (resetStep !== 'reset') {
      return
    }

    const focusTimeoutId = window.setTimeout(() => {
      focusOtpInput(0)
    }, 0)

    return () => {
      window.clearTimeout(focusTimeoutId)
    }
  }, [resetStep])

  function focusOtpInput(index: number) {
    const inputElement = otpInputRefs.current[index]
    if (!inputElement) {
      return
    }
    inputElement.focus()
    inputElement.select()
  }

  function onEmailInputChange(event: ChangeEvent<HTMLInputElement>) {
    setEmail(event.currentTarget.value)
  }

  function onOtpChange(index: number, event: ChangeEvent<HTMLInputElement>) {
    const incomingDigits = event.currentTarget.value.replace(/\D/g, '')
    setCodeError(null)

    if (!incomingDigits) {
      const nextValues = [...otpValues]
      nextValues[index] = ''
      setOtpValues(nextValues)
      return
    }

    const nextValues = [...otpValues]
    let lastUpdatedIndex = index
    for (
      let offset = 0;
      offset < incomingDigits.length && index + offset < otpLength;
      offset += 1
    ) {
      nextValues[index + offset] = incomingDigits[offset]
      lastUpdatedIndex = index + offset
    }
    setOtpValues(nextValues)

    if (lastUpdatedIndex < otpLength - 1) {
      focusOtpInput(lastUpdatedIndex + 1)
    } else {
      focusOtpInput(lastUpdatedIndex)
    }

  }

  function onOtpKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace') {
      if (otpValues[index]) {
        const nextValues = [...otpValues]
        nextValues[index] = ''
        setOtpValues(nextValues)
        return
      }

      if (index > 0) {
        event.preventDefault()
        const nextValues = [...otpValues]
        nextValues[index - 1] = ''
        setOtpValues(nextValues)
        focusOtpInput(index - 1)
      }
      return
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      focusOtpInput(index - 1)
      return
    }

    if (event.key === 'ArrowRight' && index < otpLength - 1) {
      event.preventDefault()
      focusOtpInput(index + 1)
    }
  }

  function onOtpPaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault()
    const pastedDigits = event.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, otpLength - index)

    if (!pastedDigits) {
      return
    }
    setCodeError(null)

    const nextValues = [...otpValues]
    for (let offset = 0; offset < pastedDigits.length; offset += 1) {
      nextValues[index + offset] = pastedDigits[offset]
    }
    setOtpValues(nextValues)

    const lastUpdatedIndex = Math.min(index + pastedDigits.length - 1, otpLength - 1)
    focusOtpInput(lastUpdatedIndex)

  }

  async function onResendCode() {
    if (isSubmitting || isResending) return
    if (!email.trim()) {
      error('Missing email', 'Enter your email before requesting another code.')
      return
    }

    setIsResending(true)
    try {
      await requestPasswordReset(email.trim())
      setOtpValues(initialOtpValues)
      setCodeError(null)
      focusOtpInput(0)
      success('Reset code requested', resetRequestMessage)
    } catch (caughtError) {
      const message =
        caughtError instanceof ApiError
          ? caughtError.message
          : 'Could not resend code right now. Please try again.'
      error('Resend failed', message)
    } finally {
      setIsResending(false)
    }
  }

  function onPasswordInputChange(
    key: keyof ResetPasswordValues,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const nextValue = event.currentTarget.value
    setPasswordValues((currentValues) => ({
      ...currentValues,
      [key]: nextValue,
    }))
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting || isResending) return

    if (resetStep === 'request') {
      setIsSubmitting(true)
      try {
        await requestPasswordReset(email.trim())
        setResetStep('reset')
        success('Reset code requested', resetRequestMessage)
      } catch (caughtError) {
        const message =
          caughtError instanceof ApiError
            ? caughtError.message
            : 'Could not send reset code right now. Please try again.'
        error('Request failed', message)
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    const check = validatePasswordReset({
      digits: otpValues,
      password: passwordValues.password,
      confirmPassword: passwordValues.confirmPassword,
    })
    if (check.error || !check.code) {
      error('Check your details', check.error ?? 'Enter the 6-digit code from your email.')
      return
    }

    setIsSubmitting(true)
    setCodeError(null)
    try {
      await resetPassword({
        email: email.trim(),
        otp: check.code,
        newPassword: passwordValues.password,
      })
      success('Password updated', 'Redirecting you now...')
      if (navigateTimeoutRef.current !== null) {
        window.clearTimeout(navigateTimeoutRef.current)
      }
      navigateTimeoutRef.current = window.setTimeout(() => {
        navigate('/login')
      }, 450)
    } catch (caughtError) {
      const outcome = resetFailureOutcome(caughtError, {
        digits: otpValues,
        password: passwordValues.password,
        confirmPassword: passwordValues.confirmPassword,
      })
      setOtpValues([...outcome.digits])
      setPasswordValues({ password: outcome.password, confirmPassword: outcome.confirmPassword })
      setCodeError(outcome.inlineError)
      if (outcome.inlineError) focusOtpInput(0)
      if (outcome.toast) error('Reset failed', outcome.toast)
      setIsSubmitting(false)
    }
  }

  const formTitle = 'Reset Your Password'
  const formDescription =
    resetStep === 'request'
      ? 'Enter your registered email to proceed'
      : 'Enter the 6-digit code from your email and choose a new password.'

  function renderStepContent() {
    if (resetStep === 'request') {
      return (
        <label className={authFieldClassName}>
          <span className={authLabelClassName}>Email Address</span>
          <input
            autoComplete="email"
            className={authInputClassName}
            name="email"
            onChange={onEmailInputChange}
            placeholder="Enter your email address"
            required
            type="email"
            value={email}
          />
        </label>
      )
    }

    return (
      <>
        <label className={authFieldClassName}>
          <span className={authLabelClassName}>OTP Code</span>
          <div className="grid w-full max-w-lg grid-cols-6 gap-2 sm:gap-3">
            {otpValues.map((value, index) => (
              <input
                key={`otp-${index + 1}`}
                ref={(element) => {
                  otpInputRefs.current[index] = element
                }}
                aria-label={`OTP digit ${index + 1}`}
                aria-invalid={codeError ? true : undefined}
                aria-describedby={codeError ? 'reset-code-error' : undefined}
                className="h-12 w-full min-w-0 rounded-[8px] border border-tc-auth-inputBorder text-center text-lg font-semibold text-tc-app-text outline-none transition focus:border-tc-auth-inputFocus focus:ring-4 focus:ring-tc-auth-inputFocusRing sm:h-16"
                inputMode="numeric"
                maxLength={1}
                onChange={(event) => onOtpChange(index, event)}
                onFocus={(event) => event.currentTarget.select()}
                onKeyDown={(event) => onOtpKeyDown(index, event)}
                onPaste={(event) => onOtpPaste(index, event)}
                pattern="[0-9]*"
                required
                type="text"
                value={value}
              />
            ))}
          </div>
        </label>
        {codeError ? (
          <p id="reset-code-error" role="alert" className="text-sm font-medium text-rose-600">
            {codeError}
          </p>
        ) : null}

        <p className="text-sm text-tc-auth-row">
          Didn&apos;t receive a code?{' '}
          <button
            className={classNames(
              'font-semibold text-tc-auth-link underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-auth-inputFocus',
            )}
            onClick={onResendCode}
            disabled={isSubmitting || isResending}
            type="button"
          >
            {isResending ? 'Requesting…' : 'Request a new code'}
          </button>
        </p>

        <label className={authFieldClassName}>
          <span className={authLabelClassName}>New password</span>
          <div className="relative">
            <input
              autoComplete="new-password"
              className={classNames(authInputClassName, 'pr-11')}
              minLength={RESET_PASSWORD_MIN_LENGTH}
              name="password"
              onChange={(event) => onPasswordInputChange('password', event)}
              placeholder="8 characters min"
              required
              type={isPasswordVisible ? 'text' : 'password'}
              value={passwordValues.password}
            />
            <button
              aria-label={isPasswordVisible ? 'Hide password' : 'Show password'}
              className={authPasswordToggleClassName}
              onClick={() => setIsPasswordVisible((current) => !current)}
              type="button"
            >
              <PasswordVisibilityIcon isVisible={isPasswordVisible} />
            </button>
          </div>
        </label>

        <label className={authFieldClassName}>
          <span className={authLabelClassName}>Confirm new password</span>
          <div className="relative">
            <input
              autoComplete="new-password"
              className={classNames(authInputClassName, 'pr-11')}
              minLength={RESET_PASSWORD_MIN_LENGTH}
              name="confirmPassword"
              onChange={(event) => onPasswordInputChange('confirmPassword', event)}
              placeholder="8 characters min"
              required
              type={isConfirmVisible ? 'text' : 'password'}
              value={passwordValues.confirmPassword}
            />
            <button
              aria-label={isConfirmVisible ? 'Hide password' : 'Show password'}
              className={authPasswordToggleClassName}
              onClick={() => setIsConfirmVisible((current) => !current)}
              type="button"
            >
              <PasswordVisibilityIcon isVisible={isConfirmVisible} />
            </button>
          </div>
        </label>
      </>
    )
  }

  return (
    <AuthPageFrame
      formTitle={formTitle}
      formDescription={formDescription}
      showcase={{
        avatarSrc: '/profile-picture.jpg',
        quote:
          'TruCycle makes donating my unused items easy, secure, and straightforward.',
      }}
    >
      <form className="mt-8 grid gap-4" onSubmit={onSubmit}>
        {renderStepContent()}

        <button
          className={classNames(authPrimaryButtonClassName, isSubmitting && 'opacity-80')}
          type="submit"
          disabled={isSubmitting || isResending}
          aria-busy={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <span className={authLoadingSpinnerClassName} aria-hidden />
              {resetStep === 'request' ? 'Sending code...' : 'Updating...'}
            </>
          ) : (
            resetStep === 'reset' ? 'Set Password' : 'Continue'
          )}
        </button>
      </form>

      <p
        className={classNames(
          'mt-4 text-center text-tc-auth-muted',
          authInlineMetaClassName,
        )}
      >
        Need help?{' '}
        <span className={classNames('font-semibold text-tc-auth-link')}>
          Contact Support
        </span>
      </p>
    </AuthPageFrame>
  )
}
