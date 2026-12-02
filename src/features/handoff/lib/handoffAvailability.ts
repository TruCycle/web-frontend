import { env } from '@/shared/lib/config/env'

// The build flag turns the UI on. If the API answers a handoff route with a
// bare 404 (backend flag off), the UI hides itself for the rest of the visit.
let unavailable = false

/** Build flag alone. Open dialogs stay mounted on this so they can show "not available". */
export const handoffV2Built = env.enableHandoffV2 === true
const listeners = new Set<() => void>()

export function isHandoffV2Enabled(): boolean {
  return env.enableHandoffV2 === true && !unavailable
}

export function markHandoffUnavailable(): void {
  if (unavailable) return
  unavailable = true
  listeners.forEach((listener) => listener())
}

export function subscribeHandoffAvailability(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
