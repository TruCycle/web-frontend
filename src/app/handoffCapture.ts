// Side-effect module. main.tsx imports it FIRST, so a /handoff#<token>
// fragment moves to sessionStorage before any other module (analytics SDKs,
// the router) is evaluated. Its imports must stay free of analytics code.
import { env } from '@/shared/lib/config/env'
import { captureHandoffTokenFromLocation } from '@/features/handoff/lib/handoffPending'

if (env.enableHandoffV2 && typeof window !== 'undefined') captureHandoffTokenFromLocation(window)
