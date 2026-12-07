import type { PostHog } from 'posthog-js'
import { isCurrentAuthenticationPath } from './authenticationPath'
import { clearAnalyticsCookies } from './clearAnalyticsCookies'
import { getTrackingConsentStatus } from './trackingConsent'
import { guardPostHogDelivery } from './posthogDeliveryConsent'
import { sanitizeInvestorEvent, sanitizeInvestorIdentity, type AnalyticsEvents, type InvestorEventName, type InvestorIdentity } from './investorEvents'
import { allowsInvestorAuthDelivery, investorEnvironment, isIdentityEvent, isInvestorEvent, prepareInvestorDelivery } from './investorDelivery'

let client: PostHog | null = null
let loading: Promise<void> | null = null
let isEnabled = false
let pendingPath: string | null = null
let lastPageview: string | null = null
let deliveryConsent: ReturnType<typeof guardPostHogDelivery> = null
let consentGeneration = 0
let identityGeneration = 0
let authWorkGeneration = -1
let desiredIdentity: InvestorIdentity | null = null
let appliedIdentity: string | null = null
let appliedSignature = ''
let resetRequired = false
const sensitiveUrlProperties = new Set([
  '$current_url', '$referrer', '$referring_domain', '$initial_current_url',
  '$initial_referrer', '$initial_referring_domain', '$session_entry_url', '$pathname',
])

const getEnvironment = () => investorEnvironment(import.meta.env.VITE_APP_ENV?.trim())

function applyInvestorIdentity(): void {
  const environment = getEnvironment()
  if (!client || !isEnabled || getTrackingConsentStatus() !== 'accepted' || !environment) return
  const storedUser = client.get_property?.('$user_id')
  if (typeof storedUser === 'string' && storedUser !== desiredIdentity?.id) resetRequired = true
  if (resetRequired) {
    client.reset()
    // reset() restores the SDK default opt-out; the app consent is still accepted.
    client.opt_in_capturing({ captureEventName: false })
    appliedIdentity = null
    appliedSignature = ''
    resetRequired = false
  }
  client.register({ environment })
  const signature = JSON.stringify(desiredIdentity)
  if (desiredIdentity && signature !== appliedSignature) {
    client.identify(desiredIdentity.id, desiredIdentity.properties)
    appliedIdentity = desiredIdentity.id
    appliedSignature = signature
  }
}

function runInvestorAction(action: (sdk: PostHog) => void): void {
  if (getTrackingConsentStatus() !== 'accepted' || !getEnvironment()) return
  const consentAtStart = consentGeneration
  const identityAtStart = identityGeneration
  authWorkGeneration = consentGeneration
  const run = () => {
    if (!client || !isEnabled || consentAtStart !== consentGeneration || identityAtStart !== identityGeneration ||
      getTrackingConsentStatus() !== 'accepted' || !getEnvironment()) return
    try { applyInvestorIdentity(); action(client) } catch { /* Optional analytics cannot fail an app action. */ }
  }
  try {
    syncPostHogConsent()
    if (client && isEnabled) run()
    else if (loading) void loading.then(run).catch(() => {})
  } catch { /* Missing/inaccessible optional SDK must not break authentication. */ }
}

export function captureInvestorEvent<E extends InvestorEventName>(name: E, properties: AnalyticsEvents[E]): void {
  const event = sanitizeInvestorEvent(name, properties)
  if (!event) return
  runInvestorAction(sdk => sdk.capture(event.name, { ...event.properties, environment: getEnvironment() }))
}

/** Bind a network action to the consent/account that started it, not a later session. */
export function beginInvestorAction() {
  const accepted = getTrackingConsentStatus() === 'accepted'
  const consentAtStart = consentGeneration
  const identityAtStart = identityGeneration
  return <E extends InvestorEventName>(name: E, properties: AnalyticsEvents[E]): void => {
    if (!accepted || consentAtStart !== consentGeneration || identityAtStart !== identityGeneration) return
    captureInvestorEvent(name, properties)
  }
}

/** Current auth state may be hydrated after acceptance; past denied actions are never replayed. */
export function setInvestorIdentity(user: unknown): void {
  const next = sanitizeInvestorIdentity(user)
  if (JSON.stringify(next) === JSON.stringify(desiredIdentity)) return
  if (next?.id !== desiredIdentity?.id) {
    identityGeneration += 1
    if (appliedIdentity !== null) resetRequired = true
  }
  desiredIdentity = next
  runInvestorAction(() => {})
}

function withoutUrlProperties(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutUrlProperties)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !sensitiveUrlProperties.has(key))
    .map(([key, nested]) => [key, withoutUrlProperties(nested)]))
}

function capturePendingPageview(): void {
  if (!client || !isEnabled || getTrackingConsentStatus() !== 'accepted' || isCurrentAuthenticationPath()) return
  if (pendingPath === null || pendingPath === lastPageview) return
  client.capture('$pageview', { page_path: pendingPath })
  lastPageview = pendingPath
}

export function syncPostHogConsent(): void {
  if (getTrackingConsentStatus() !== 'accepted') {
    consentGeneration += 1
    authWorkGeneration = -1
    if (client) resetRequired = true
    deliveryConsent?.revoke()
    isEnabled = false
    pendingPath = null
    lastPageview = null
    client?.opt_out_capturing()
    client?.stopSessionRecording()
    clearAnalyticsCookies((name) => name.startsWith('ph_'))
    const token = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN?.trim()
    if (typeof window !== 'undefined' && token) {
      // The SDK also keeps window identifiers outside its main persistence key.
      // Keep its opt-out preference, but remove identifiers for this project.
      for (const storageName of ['localStorage', 'sessionStorage'] as const) {
        for (const suffix of ['posthog', 'window_id', 'primary_window_exists']) {
          try {
            window[storageName].removeItem(`ph_${token}_${suffix}`)
          } catch { /* A blocked store must not prevent cleanup in the other. */ }
        }
      }
    }
    return
  }
  if (isCurrentAuthenticationPath()) {
    pendingPath = null
    lastPageview = null
    if (authWorkGeneration !== consentGeneration) return
  }
  if (client) {
    if (!isEnabled) client.opt_in_capturing({ captureEventName: false })
    isEnabled = true
    try { applyInvestorIdentity() } catch { /* Optional identity must not break a consent change. */ }
    capturePendingPageview()
    return
  }
  const token = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN?.trim()
  if (!token || loading) return
  loading = import('posthog-js').then(({ default: posthog }) => {
    if (getTrackingConsentStatus() !== 'accepted' || (isCurrentAuthenticationPath() && authWorkGeneration !== consentGeneration)) return
    const delivery = deliveryConsent ?? guardPostHogDelivery(posthog, () =>
      getTrackingConsentStatus() === 'accepted',
      event => !isCurrentAuthenticationPath() || allowsInvestorAuthDelivery(event, desiredIdentity),
    )
    // An incompatible SDK must leave optional analytics disabled.
    if (!delivery) return
    deliveryConsent = delivery
    posthog.init(token, {
      // Pinned: the policy pages promise EU processing, so no env override or SDK US default.
      api_host: 'https://eu.i.posthog.com', defaults: '2026-01-30',
      opt_out_capturing_by_default: true, opt_out_persistence_by_default: true,
      // The SDK persists session-entry URLs before before_send. Keep attribution
      // and anonymous IDs in memory so auth tokens never enter browser storage.
      persistence: 'memory',
      autocapture: false, capture_pageview: false, capture_pageleave: false,
      disable_session_recording: true, advanced_disable_flags: true,
      disable_external_dependency_loading: true, disable_surveys: true,
      disable_conversations: true, disable_product_tours: true,
      // Avoid asynchronous compression between the delivery check and transport.
      disable_compression: true,
      save_campaign_params: false, save_referrer: false,
      property_denylist: [...sensitiveUrlProperties],
      before_send: (event) => {
        if (!event || getTrackingConsentStatus() !== 'accepted') return null
        const investor = isInvestorEvent(event.event) || isIdentityEvent(event.event)
        const clean = investor
          ? prepareInvestorDelivery(event, getEnvironment(), token, desiredIdentity)
          : isCurrentAuthenticationPath() ? null : withoutUrlProperties(event)
        return clean ? delivery.allow(clean as typeof event) : null
      },
    })
    client = posthog
    // No async boundary occurs between the final consent check and init/opt-in.
    client.opt_in_capturing({ captureEventName: false })
    isEnabled = true
    try { applyInvestorIdentity() } catch { /* Optional identity must not break SDK readiness. */ }
    capturePendingPageview()
  }).catch(() => {
    // Optional analytics must not break the app; a later route/choice may retry.
  }).finally(() => { loading = null })
}

export function trackPostHogPageview(path: string): void {
  if (getTrackingConsentStatus() !== 'accepted' || isCurrentAuthenticationPath()) return
  pendingPath = path.split(/[?#]/, 1)[0]
  syncPostHogConsent()
}
