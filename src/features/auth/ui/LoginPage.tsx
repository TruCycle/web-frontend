import { type ChangeEvent, type FormEvent, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { resendVerificationEmail } from '@/features/auth/api/authApi'
import { useAuthSession } from '@/shared/context/useAuthSession'
import { useGoogleOneTap } from '@/shared/hooks/useGoogleOneTap'
import { ApiError } from '@/shared/types/network'
import { useToast } from '@/shared/ui/toast/useToast'
import { classNames } from '@/shared/utils/classNames'
import { authReturnPath } from '@/shared/lib/auth/returnPath'
import { withPendingHandoff } from '@/features/handoff/lib/handoffReturn'
import { isInactiveAccountError } from '../lib/loginRecovery'
import { AuthCheckbox } from './components/AuthCheckbox'
import { GoogleSignInButton } from './components/GoogleSignInButton'
import { PasswordVisibilityIcon } from './components/PasswordVisibilityIcon'
import {
  AuthPageFrame,
  authFieldClassName,
  authFooterCopyClassName,
  authFooterLinkClassName,
  authInlineMetaClassName,
  authInputClassName,
  authLabelClassName,
  authLoadingSpinnerClassName,
  authPasswordToggleClassName,
  authPrimaryButtonClassName,
} from './components/AuthPageFrame'

interface LoginFormValues {
  readonly email: string
  readonly password: string
  readonly keepLoggedIn: boolean
}

const initialFormValues: LoginFormValues = {
  email: '',
  password: '',
  keepLoggedIn: true,
}

export default function LoginPage() {
  const location = useLocation()
  const redirectTo = withPendingHandoff(authReturnPath(location.state))
  const needsSignIn = Boolean(location.state && typeof location.state === 'object' && 'reason' in location.state && location.state.reason === 'sign-in-required')
  useGoogleOneTap({ redirectTo })
  const [formValues, setFormValues] = useState(initialFormValues)
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [inactiveEmail, setInactiveEmail] = useState<string | null>(null)
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const navigate = useNavigate()
  const { login, signOutNotice, retryServerSignOut, canRetryServerSignOut } = useAuthSession()
  const { success, error } = useToast()

  function onInputChange(
    key: keyof Pick<LoginFormValues, 'email' | 'password'>,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const nextValue = event.currentTarget.value
    setFormValues((currentValues) => ({
      ...currentValues,
      [key]: nextValue,
    }))
    if (key === 'email') {
      setInactiveEmail(null)
      setResendState('idle')
    }
  }

  function onKeepLoggedInChange(event: ChangeEvent<HTMLInputElement>) {
    const isChecked = event.currentTarget.checked
    setFormValues((currentValues) => ({
      ...currentValues,
      keepLoggedIn: isChecked,
    }))
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget

    if (!form.checkValidity()) {
      form.reportValidity()
      return
    }

    setIsSubmitting(true)
    setInactiveEmail(null)
    setResendState('idle')
    try {
      await login(
        {
          email: formValues.email.trim(),
          password: formValues.password,
        },
        { rememberSession: formValues.keepLoggedIn },
      )
      success('Login successful', 'Welcome back to TruCycle.')
      navigate(redirectTo, { replace: true })
    } catch (caughtError) {
      if (isInactiveAccountError(caughtError)) {
        setInactiveEmail(formValues.email.trim())
      }
      const message =
        caughtError instanceof ApiError
          ? caughtError.message
          : 'Unable to login right now. Please try again.'
      error('Login failed', message)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function onResendVerification() {
    if (!inactiveEmail || resendState === 'sending') return
    setResendState('sending')
    try {
      await resendVerificationEmail(inactiveEmail)
      setResendState('sent')
    } catch {
      setResendState('error')
    }
  }

  return (
    <AuthPageFrame
      formTitle="Login"
      formDescription="Enter the details below to login to your account"
      footer={
        <p className={authFooterCopyClassName}>
          Don&apos;t have an account?{' '}
          <Link className={authFooterLinkClassName} to="/signup">
            Sign up
          </Link>
        </p>
      }
    >
      {needsSignIn && <p role="status" className="mt-4 text-sm leading-5 text-tc-brand-body">Sign in to continue to your page.</p>}
      {signOutNotice && <div className="mt-4 rounded-tc-md border border-tc-brand-mintLine bg-tc-brand-mintSoft px-3.5 py-3 text-sm leading-5 text-tc-brand-ink">
        <p role="status">{signOutNotice}</p>
        {canRetryServerSignOut && retryServerSignOut && <button type="button" className="mt-2 min-h-11 font-semibold text-tc-brand-deep underline underline-offset-4 hover:text-black" onClick={() => void retryServerSignOut()}>Retry server sign-out</button>}
      </div>}
      {inactiveEmail && (
        <div role="status" className="mt-4 rounded-tc-md border border-tc-brand-line bg-tc-brand-soft px-3.5 py-3 text-sm leading-5 text-tc-brand-ink">
          <p className="m-0 font-medium">Your email is not verified yet.</p>
          <button
            type="button"
            className="mt-2 min-h-11 font-semibold text-tc-brand-deep underline underline-offset-4 hover:text-black disabled:opacity-60"
            disabled={resendState === 'sending'}
            onClick={() => void onResendVerification()}
          >
            {resendState === 'sending' ? 'Sending verification email...' : `Send a new verification email to ${inactiveEmail}`}
          </button>
          {resendState === 'sent' && (
            <p className="mt-2 mb-0 text-xs text-tc-brand-body">
              Verification email requested for {inactiveEmail}. Check your inbox and spam folder.
            </p>
          )}
          {resendState === 'error' && (
            <p className="mt-2 mb-0 text-xs text-tc-brand-danger">
              Could not request verification right now. Please try again shortly.
            </p>
          )}
        </div>
      )}
      <form className="mt-6 grid gap-4" onSubmit={onSubmit}>
        <label className={authFieldClassName}>
          <span className={authLabelClassName}>Email Address</span>
          <input
            autoComplete="email"
            className={authInputClassName}
            name="email"
            onChange={(event) => onInputChange('email', event)}
            placeholder="Enter your email address"
            required
            type="email"
            value={formValues.email}
          />
        </label>

        <label className={authFieldClassName}>
          <span className={authLabelClassName}>Password</span>
          <div className="relative">
            <input
              autoComplete="current-password"
              className={classNames(authInputClassName, 'pr-12')}
              minLength={8}
              name="password"
              onChange={(event) => onInputChange('password', event)}
              placeholder="8 characters min"
              required
              type={isPasswordVisible ? 'text' : 'password'}
              value={formValues.password}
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

        <div className="flex items-center justify-between gap-4 max-sm:flex-wrap">
          <AuthCheckbox
            checked={formValues.keepLoggedIn}
            className={authInlineMetaClassName}
            label="Keep me logged in"
            name="keepLoggedIn"
            onChange={onKeepLoggedInChange}
          />
          <Link
            className={classNames('inline-flex min-h-11 items-center bg-transparent p-0 font-semibold text-tc-brand-deep underline underline-offset-4 hover:text-black', authInlineMetaClassName)}
            to="/reset-password"
          >
            Forgot password?
          </Link>
        </div>

        <button
          className={classNames(authPrimaryButtonClassName, isSubmitting && 'opacity-80')}
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <span className={authLoadingSpinnerClassName} aria-hidden />
              Logging in...
            </>
          ) : (
            'Log in'
          )}
        </button>

        <Link className={authFooterLinkClassName} to="/auth/verify-email">Need a new verification email?</Link>

        <GoogleSignInButton redirectTo={redirectTo} text="signin_with" />
      </form>
    </AuthPageFrame>
  )
}
