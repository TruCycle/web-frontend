import type { PostHog } from 'posthog-js'

/**
 * Compatibility boundary for posthog-js 1.386.6. Its public before_send hook
 * runs before batching; queued/retry/unload requests bypass consent afterwards.
 * Keep this adapter covered by real-SDK browser checks when upgrading the pin.
 */
export function guardPostHogDelivery(
  client: Pick<PostHog, '_send_request'>,
  canSend: () => boolean,
  canDeliverEvent: (event: object) => boolean = () => true,
) {
  if (typeof client._send_request !== 'function') return null
  const sendRequest = client._send_request.bind(client)
  let allowedEvents = new WeakSet<object>()

  client._send_request = (request) => {
    if (!canSend()) return
    const events: unknown[] = Array.isArray(request.data) ? request.data : [request.data]
    if (events.length === 0 || !events.every((event) =>
      typeof event === 'object' && event !== null && allowedEvents.has(event) && canDeliverEvent(event),
    )) return
    sendRequest(request)
  }

  return {
    allow<T extends object>(event: T): T {
      if (canSend()) allowedEvents.add(event)
      return event
    },
    revoke(): void {
      // Discard old captures even if consent is accepted again before a retry.
      allowedEvents = new WeakSet<object>()
    },
  }
}
