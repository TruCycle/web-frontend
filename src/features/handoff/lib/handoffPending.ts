import { isHandoffPath, isHandoffToken, tokenFromHash } from './handoffLink'

// A scanned link's token waits in sessionStorage (this tab only) while the
// visitor signs in. It is never put in a sign-in URL, router state or a log.
const storageKey = 'tc_handoff_pending'
// Tokens are opaque, so the collector's tab can't read their expiry. Keep the
// pending token for the backend's longest possible token life (B3
// HANDOFF_TOKEN_TTL_SECONDS is capped at 3600 s); the server still rejects an
// expired token with 410.
export const PENDING_HANDOFF_MAX_AGE_MS = 60 * 60 * 1000
const maxAgeMs = PENDING_HANDOFF_MAX_AGE_MS

interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

interface LocationWindow {
  readonly location: { readonly pathname: string; readonly search: string; readonly hash: string }
  readonly history: { readonly state: unknown; replaceState(data: unknown, unused: string, url?: string): void }
  readonly sessionStorage: StorageLike
}

function sessionStore(): StorageLike | null {
  try { return typeof window === 'undefined' ? null : window.sessionStorage } catch { return null }
}

export function savePendingHandoffToken(token: string, store = sessionStore(), now = Date.now()): boolean {
  if (!store || !isHandoffToken(token)) return false
  try { store.setItem(storageKey, JSON.stringify({ token, savedAt: now })); return true } catch { return false }
}

export function readPendingHandoffToken(store = sessionStore(), now = Date.now()): string | null {
  if (!store) return null
  try {
    const raw = store.getItem(storageKey)
    if (!raw) return null
    const value: unknown = JSON.parse(raw)
    if (value && typeof value === 'object' && 'token' in value && 'savedAt' in value &&
        isHandoffToken(value.token) && typeof value.savedAt === 'number' &&
        value.savedAt <= now && now - value.savedAt < maxAgeMs) return value.token
    store.removeItem(storageKey)
  } catch { /* Unreadable storage means there is no pending handoff. */ }
  return null
}

export function clearPendingHandoffToken(store = sessionStore()): void {
  try { store?.removeItem(storageKey) } catch { /* Nothing to clear. */ }
}

/**
 * On /handoff, moves the token out of the address bar into sessionStorage and
 * strips the fragment before analytics or the router read the URL.
 */
export function captureHandoffTokenFromLocation(target: LocationWindow): boolean {
  const { pathname, search, hash } = target.location
  if (!isHandoffPath(pathname) || !hash) return false
  const token = tokenFromHash(hash)
  let saved = false
  try { saved = token ? savePendingHandoffToken(token, target.sessionStorage) : false } catch { saved = false }
  try { target.history.replaceState(target.history.state, '', pathname + search) } catch { /* Keep going. */ }
  return saved
}

// A normal sign-out clears the pending token. The wrong-account screen's
// "Sign out and switch account" (and an ended session) keep it once, so the
// right account can finish the handoff after signing in.
let keepOnNextSignOut = false

export function keepPendingHandoffOnNextSignOut(): void {
  keepOnNextSignOut = true
}

export function clearPendingHandoffOnSignOut(store = sessionStore()): void {
  if (keepOnNextSignOut) {
    keepOnNextSignOut = false
    return
  }
  clearPendingHandoffToken(store)
}
