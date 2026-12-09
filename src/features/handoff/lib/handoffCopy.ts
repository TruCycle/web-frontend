import type { HandoffFailure } from './handoffErrors'

export interface HandoffMessage {
  readonly title: string
  readonly body: string
  /** 'neutral' for outcomes that are not errors: a fallback, a renewed sign-in, or a handoff that may already be done. */
  readonly tone?: 'neutral'
}

export type HandoffContext = 'donor' | 'collector'

const generic: HandoffMessage = {
  title: 'Something went wrong',
  body: 'We couldn’t complete this step. Please try again.',
}

/** Plain-language copy for each outcome. Status codes and response bodies are never shown. */
export function handoffFailureMessage(
  failure: HandoffFailure,
  context: HandoffContext,
  options: { readonly afterUncertainAttempt?: boolean } = {},
): HandoffMessage {
  if (context === 'donor') {
    switch (failure) {
      case 'unavailable': return { title: 'Handoff codes aren’t available yet', body: 'The collector can still use Confirm collection on their item.', tone: 'neutral' }
      case 'signed-out': return { title: 'Sign in to continue', body: 'Your sign-in has ended. Sign in again to show the handoff code.' }
      case 'invalid-request': return { title: 'This item can’t be handed over', body: 'Refresh your listings and try again.' }
      case 'wrong-account': return { title: 'Only the donor can show this code', body: 'Sign in with the account that listed this item.' }
      case 'not-found': return { title: 'No approved request found', body: 'This item has no approved request to hand over. Refresh your listings and try again.' }
      case 'conflict': return { title: 'This item can’t be handed over now', body: 'It may already be collected, or the request may have changed. Refresh your listings.' }
      case 'expired-or-used': return { title: 'This code can’t be used', body: 'Tap New code to make a fresh one.' }
      case 'rate-limited': return { title: 'Too many new codes', body: 'Wait a few minutes before making another code.' }
      case 'retry': return { title: 'Please try again', body: 'Your sign-in was renewed. Tap New code to continue.', tone: 'neutral' }
      case 'timeout': return { title: 'The connection timed out', body: 'Check your connection and tap New code.' }
      default: return generic
    }
  }
  switch (failure) {
    case 'unavailable': return { title: 'Handoff codes aren’t available yet', body: 'You can still use Confirm collection on your item in My Selected Items.', tone: 'neutral' }
    case 'signed-out': return { title: 'Sign in to continue', body: 'Your sign-in has ended. Sign in again and we’ll finish the handoff.' }
    case 'invalid-request': return { title: 'That code doesn’t look right', body: 'Check the 6-character code with the donor and try again.' }
    case 'wrong-account': return {
      title: 'This code is for a different account',
      body: 'Only the person whose request the donor approved can collect with this code. If that’s you, sign out and sign in with the account you used to request the item. If you’re the donor, ask the collector to scan it instead.',
    }
    case 'expired-or-used': return options.afterUncertainAttempt
      ? { title: 'This handoff may already be complete', body: 'We didn’t hear back the first time. Check My Selected Items before asking the donor for a new code.', tone: 'neutral' }
      : { title: 'This code has expired or was already used', body: 'Ask the donor to tap New code and show you the new one.' }
    case 'not-found': return { title: 'We couldn’t find this handoff', body: 'Check the code with the donor, or ask them to tap New code.' }
    case 'conflict': return { title: 'This item can’t be collected now', body: 'It may already be collected, or the request may have changed. Check My Selected Items.' }
    case 'rate-limited': return { title: 'Too many attempts', body: 'Wait a few minutes, then try again or ask the donor for a new code.' }
    case 'retry': return { title: 'Please try again', body: 'Your sign-in was renewed. Try again to finish the handoff.', tone: 'neutral' }
    case 'timeout': return { title: 'We couldn’t confirm the handoff', body: 'The connection timed out. It may already be complete, so check My Selected Items before trying again.', tone: 'neutral' }
    default: return { title: 'Something went wrong', body: 'We couldn’t complete the handoff. Please try again.' }
  }
}

/** "4:05" style countdown; never negative. */
export function formatHandoffCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
