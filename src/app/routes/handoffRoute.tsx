import { lazy, Suspense } from 'react'
import { Route } from 'react-router-dom'
import { env } from '@/shared/lib/config/env'
import { LoadingState } from '@/shared/ui/loading/LoadingState'

function createHandoffRoute() {
  const HandoffPage = lazy(() => import('@/features/handoff/ui/HandoffPage'))

  return (
    <Route
      path="/handoff"
      element={
        <Suspense fallback={<LoadingState variant="page" label="Loading" />}>
          <HandoffPage />
        </Suspense>
      }
    />
  )
}

// D1 handoff (VITE_HANDOFF_V2). Public route: the page itself sends signed-out
// visitors to sign in. Registered outside AppRoutes.tsx so the staging route
// inventory, and so the Worker, are unchanged while the flag is off.
export const handoffRoute = env.enableHandoffV2 ? createHandoffRoute() : null
