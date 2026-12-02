// A handoff QR holds https://trucycle.co.uk/handoff#<token>. The token sits in
// the fragment so it is never sent to a server in a request line or referrer.
export const HANDOFF_PATH = '/handoff'
const productionHosts = ['trucycle.co.uk', 'www.trucycle.co.uk']
// Backend tokens are 43-character unpadded base64url.
const tokenPattern = /^[A-Za-z0-9_-]{43}$/

export function isHandoffToken(value: unknown): value is string {
  return typeof value === 'string' && tokenPattern.test(value)
}

export function isHandoffPath(pathname: string): boolean {
  return pathname === HANDOFF_PATH || pathname === HANDOFF_PATH + '/'
}

/** Reads a token from a location hash such as "#abc". Returns null for anything else. */
export function tokenFromHash(hash: string): string | null {
  if (!hash.startsWith('#')) return null
  const value = hash.slice(1)
  return isHandoffToken(value) ? value : null
}

/**
 * Accepts only a TruCycle handoff link (production hosts, or this site's own
 * origin so staging builds work). Anything else, including a bare item id,
 * is rejected as an invalid QR.
 */
export function parseHandoffQr(payload: string, currentOrigin?: string): string | null {
  let url: URL
  try { url = new URL(payload.trim()) } catch { return null }
  const sameOrigin = Boolean(currentOrigin) && (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === currentOrigin
  const production = url.protocol === 'https:' && productionHosts.includes(url.hostname) && url.port === ''
  if (!sameOrigin && !production) return null
  if (url.username || url.password || url.search || !isHandoffPath(url.pathname)) return null
  return tokenFromHash(url.hash)
}
