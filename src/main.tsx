import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import '@/shared/styles/global.css'
import { env } from '@/shared/lib/config/env'
import { captureHandoffTokenFromLocation } from '@/features/handoff/lib/handoffPending'

// Move a /handoff#<token> fragment into sessionStorage before analytics or the
// router read the URL. Off unless VITE_HANDOFF_V2 is on.
if (env.enableHandoffV2) captureHandoffTokenFromLocation(window)

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element not found')
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
