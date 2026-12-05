import { useSyncExternalStore } from 'react'
import { isHandoffV2Enabled, subscribeHandoffAvailability } from '../lib/handoffAvailability'

/** True only when VITE_HANDOFF_V2 is on and the API has not reported the routes missing. */
export function useHandoffV2(): boolean {
  return useSyncExternalStore(subscribeHandoffAvailability, isHandoffV2Enabled, isHandoffV2Enabled)
}
