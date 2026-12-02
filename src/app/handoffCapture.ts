// Side-effect module. main.tsx imports it FIRST, so a /handoff#<token>
// fragment moves to sessionStorage before any other module (analytics SDKs,
// the router) is evaluated. Its imports must stay free of analytics code.
import { env } from '@/shared/lib/config/env'
import { onSignOut } from '@/shared/lib/auth/signOutCleanup'
import { captureHandoffTokenFromLocation, clearPendingHandoffOnSignOut } from '@/features/handoff/lib/handoffPending'

if (env.enableHandoffV2) {
  // A shared tab must not hand the next person's sign-in a stranger's handoff.
  onSignOut(() => clearPendingHandoffOnSignOut())
  if (typeof window !== 'undefined') captureHandoffTokenFromLocation(window)
}
