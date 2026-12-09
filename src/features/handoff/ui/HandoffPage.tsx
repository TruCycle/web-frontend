import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuthSession } from '@/shared/context/useAuthSession'
import { usePageMeta } from '@/shared/hooks/usePageMeta'
import { Button } from '@/shared/ui/button/Button'
import { LoadingState } from '@/shared/ui/loading/LoadingState'
import { SessionUnavailable } from '@/shared/ui/auth/SessionUnavailable'
import { completeHandoff } from '../api/handoffApi'
import { useHandoffV2 } from '../hooks/useHandoffV2'
import { handoffFailureMessage } from '../lib/handoffCopy'
import { classifyHandoffError, isUncertainFailure, type HandoffFailure } from '../lib/handoffErrors'
import { HANDOFF_PATH } from '../lib/handoffLink'
import { handoffPageScreen, shouldSendHandoff, type HandoffOutcome } from '../lib/handoffPageState'
import {
  captureHandoffTokenFromLocation,
  clearPendingHandoffToken,
  keepPendingHandoffOnNextSignOut,
  readPendingHandoffToken,
} from '../lib/handoffPending'

// Outcomes where a retry with the same token can still succeed keep the token.
const keepsToken = new Set<HandoffFailure>(['signed-out', 'wrong-account', 'retry', 'timeout', 'rate-limited', 'error', 'invalid-response'])

// The sign-in page gets a bare /handoff return path; the token stays in sessionStorage.
const signInState = { from: { pathname: HANDOFF_PATH }, reason: 'sign-in-required' } as const

function readToken(): string | null {
  if (typeof window !== 'undefined') captureHandoffTokenFromLocation(window)
  return readPendingHandoffToken()
}

export default function HandoffPage() {
  usePageMeta({ title: 'Collect an item — TruCycle', description: 'Complete a TruCycle handoff.', noIndex: true })
  const { isAuthenticated, isBootstrapping, isSessionUnavailable, logout } = useAuthSession()
  const isEnabled = useHandoffV2()
  const [token] = useState(readToken)
  const [attempt, setAttempt] = useState(0)
  const [confirmed, setConfirmed] = useState(false)
  const [outcome, setOutcome] = useState<HandoffOutcome>({ phase: 'pending' })
  const renewedOnce = useRef(false)
  const uncertain = useRef(false)
  // Once a request settles, never resend the same single-use token on a re-render
  // (for example when the session re-checks). Only Try again clears this.
  const settled = useRef(false)
  const handled = useRef<Promise<unknown> | null>(null)

  const pageInput = { isBootstrapping, isSessionUnavailable, isEnabled, hasToken: Boolean(token), isAuthenticated, confirmed, outcome }
  const sendNow = shouldSendHandoff(pageInput)

  useEffect(() => {
    if (!token || !sendNow || settled.current) return
    // Re-runs (StrictMode, a session re-check) share the in-flight request;
    // its result is handled once, even if this effect has since been cleaned up.
    const request = completeHandoff({ token })
    if (handled.current === request) return
    handled.current = request
    request.then(
      () => {
        settled.current = true
        clearPendingHandoffToken()
        setOutcome({ phase: 'completed' })
      },
      (error: unknown) => {
        const failure = classifyHandoffError(error)
        if (!keepsToken.has(failure)) clearPendingHandoffToken()
        // The session ended: sign out locally, then the sign-in redirect below resumes this handoff.
        if (failure === 'signed-out') { keepPendingHandoffOnNextSignOut(); void logout() }
        if (failure === 'retry' && !renewedOnce.current) {
          renewedOnce.current = true
          setAttempt((value) => value + 1)
          return
        }
        settled.current = true
        const afterUncertainAttempt = uncertain.current
        if (isUncertainFailure(failure)) uncertain.current = true
        setOutcome({ phase: 'failed', failure, afterUncertainAttempt })
      },
    )
  }, [token, sendNow, attempt, logout])

  const screen = handoffPageScreen(pageInput)
  if (screen === 'checking-session') return <LoadingState variant="page" label="Checking session" />
  if (screen === 'session-unavailable') return <SessionUnavailable />
  if (screen === 'unavailable') return <HandoffScreen {...handoffFailureMessage('unavailable', 'collector')} />
  if (screen === 'completed') {
    return <HandoffScreen title="Collection complete" body="The handoff is done and the item is marked as collected. Thanks for giving it another life." />
  }
  if (screen === 'no-token') {
    return (
      <HandoffScreen
        title="No handoff code found"
        body="Scan the QR code on the donor’s screen again, or open My Selected Items and type the 6-character code."
      />
    )
  }
  if (screen === 'sign-in') return <Navigate replace to="/login" state={signInState} />
  if (screen === 'confirm') {
    return (
      <HandoffScreen
        title="Confirm you’ve received the item"
        body="Only confirm once the donor has handed the item to you. This completes the collection."
      >
        <Button variant="primary" onClick={() => setConfirmed(true)}>I’ve received the item</Button>
      </HandoffScreen>
    )
  }
  if (screen === 'completing' || outcome.phase !== 'failed') return <LoadingState variant="page" label="Completing handoff" />

  const message = handoffFailureMessage(outcome.failure, 'collector', { afterUncertainAttempt: outcome.afterUncertainAttempt })
  const canRetry = keepsToken.has(outcome.failure) && outcome.failure !== 'wrong-account'
  return (
    <HandoffScreen title={message.title} body={message.body}>
      {outcome.failure === 'wrong-account' ? (
        <Button variant="primary" onClick={() => { keepPendingHandoffOnNextSignOut(); void logout() }}>Sign out and switch account</Button>
      ) : null}
      {canRetry ? (
        <Button variant="primary" onClick={() => { settled.current = false; setOutcome({ phase: 'pending' }); setAttempt((value) => value + 1) }}>
          Try again
        </Button>
      ) : null}
    </HandoffScreen>
  )
}

function HandoffScreen({ title, body, children }: { readonly title: string; readonly body: string; readonly children?: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-tc-brand-haze px-4 py-10">
      <section className="w-full max-w-md space-y-4 rounded-tc-xl border border-tc-brand-line bg-white p-6 text-center shadow-tc-card sm:p-8" aria-live="polite">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-tc-brand-ink">{title}</h1>
        <p className="text-sm leading-6 text-tc-brand-body">{body}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {children}
          <Link
            to="/collected"
            className="inline-flex min-h-11 items-center justify-center rounded-tc-md border border-tc-brand-control bg-white px-4 py-3 text-sm font-semibold text-tc-brand-deep hover:bg-tc-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tc-brand-deep"
          >
            My Selected Items
          </Link>
        </div>
      </section>
    </main>
  )
}
