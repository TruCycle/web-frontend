import type { HandoffFailure } from './handoffErrors'

export type HandoffOutcome =
  | { readonly phase: 'pending' }
  | { readonly phase: 'completed' }
  | { readonly phase: 'failed'; readonly failure: HandoffFailure; readonly afterUncertainAttempt: boolean }

export type HandoffScreen =
  | 'checking-session'
  | 'session-unavailable'
  | 'unavailable'
  | 'completed'
  | 'no-token'
  | 'sign-in'
  | 'confirm'
  | 'completing'
  | 'failed'

export interface HandoffPageInput {
  readonly isBootstrapping: boolean
  readonly isSessionUnavailable: boolean
  readonly isEnabled: boolean
  readonly hasToken: boolean
  readonly isAuthenticated: boolean
  readonly confirmed: boolean
  readonly outcome: HandoffOutcome
}

/**
 * Which /handoff screen to show. Opening the link never completes the
 * handoff by itself: a signed-in collector must first tap to confirm they
 * have the item, so a link pasted into a chat can't complete it unmet.
 */
export function handoffPageScreen(input: HandoffPageInput): HandoffScreen {
  const { outcome } = input
  if (input.isBootstrapping) return 'checking-session'
  if (input.isSessionUnavailable) return 'session-unavailable'
  if (!input.isEnabled) return 'unavailable'
  if (outcome.phase === 'completed') return 'completed'
  if (!input.hasToken) return 'no-token'
  if (!input.isAuthenticated) return 'sign-in'
  if (outcome.phase === 'failed') return outcome.failure === 'signed-out' ? 'completing' : 'failed'
  return input.confirmed ? 'completing' : 'confirm'
}

/** The completion request may be sent only from the confirmed, signed-in state. */
export function shouldSendHandoff(input: HandoffPageInput): boolean {
  return handoffPageScreen(input) === 'completing' && input.confirmed && input.outcome.phase === 'pending'
}
