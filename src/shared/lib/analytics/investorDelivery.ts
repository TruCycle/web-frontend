import { investorEventNames, sanitizeInvestorEvent, sanitizeInvestorIdentity, type InvestorIdentity } from './investorEvents'
import { isAuthenticationPath } from './authenticationPath'

export type InvestorEnvironment = 'staging' | 'production'
export function investorEnvironment(value: unknown): InvestorEnvironment | null {
  return value === 'staging' || value === 'production' ? value : null
}
export function isInvestorEvent(name: unknown): boolean {
  return typeof name === 'string' && investorEventNames.some(allowed => allowed === name)
}
function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null
}
export function isIdentityEvent(name: unknown): boolean {
  return name === '$identify' || name === '$set'
}
export function allowsInvestorAuthDelivery(event: unknown, identity: InvestorIdentity | null): boolean {
  const raw = record(event)
  if (!raw) return false
  if (isInvestorEvent(raw.event)) return true
  const path = record(raw.properties)?.page_path
  // Only previously accepted public pageviews can be marked by the send guard.
  // Auth pageviews are rejected at capture; don't lose a manual event in a mixed batch.
  if (raw.event === '$pageview' && typeof path === 'string') {
    return path.startsWith('/') && !/[?#]/.test(path) && !isAuthenticationPath(path)
  }
  return isIdentityEvent(raw.event) && identity !== null && record(raw.properties)?.distinct_id === identity.id
}

// Keep only SDK metadata needed for ingestion, identity and the approved host filter.
// In particular, do not forward arbitrary custom fields, URLs or auto person props.
const sdkProperties = new Set([
  'token', 'distinct_id', '$device_id', '$user_id', '$anon_distinct_id', '$is_identified',
  '$host', '$lib', '$lib_version', '$insert_id', '$session_id', '$window_id', '$process_person_profile',
])
export function prepareInvestorDelivery(
  input: unknown, environment: InvestorEnvironment | null, token: string | undefined,
  identity: InvestorIdentity | null,
): Record<string, unknown> | null {
  try {
    const raw = record(input)
    const properties = record(raw?.properties)
    if (!raw || !properties || !environment || !token || properties.token !== token) return null
    if (!sanitizeInvestorIdentity({ id: properties.distinct_id })) return null
    const manual = isInvestorEvent(raw.event) ? sanitizeInvestorEvent(raw.event, properties) : null
    const person = isIdentityEvent(raw.event)
    if (!manual && !(person && identity && properties.distinct_id === identity.id)) return null
    const safe: Record<string, unknown> = Object.fromEntries(Object.entries(properties).filter(([key]) => sdkProperties.has(key)))
    // These IDs are opaque, never an email/name supplied by another caller.
    for (const key of ['distinct_id', '$device_id', '$user_id', '$anon_distinct_id']) {
      if (safe[key] !== undefined && !sanitizeInvestorIdentity({ id: safe[key] })) return null
    }
    Object.assign(safe, manual?.properties, { environment })
    const result: Record<string, unknown> = { event: raw.event, properties: safe }
    if (typeof raw.uuid === 'string' && sanitizeInvestorIdentity({ id: raw.uuid })) result.uuid = raw.uuid
    if (raw.timestamp instanceof Date && Number.isFinite(raw.timestamp.getTime())) result.timestamp = raw.timestamp
    if (typeof raw.timestamp === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(raw.timestamp) && Number.isFinite(Date.parse(raw.timestamp))) result.timestamp = raw.timestamp
    if (person && identity) {
      // The pinned SDK uses capture options for $identify but nested props for $set.
      if (raw.event === '$set') safe.$set = identity.properties
      else result.$set = identity.properties
    }
    return result
  } catch { return null }
}
