import { apiRequest } from '@/shared/lib/api/client'
import { unwrapApiData } from '@/shared/lib/api/envelope'
import { beginInvestorAction } from '@/shared/lib/analytics/posthogAnalytics'
import { markHandoffUnavailable } from '../lib/handoffAvailability'
import { classifyHandoffError, HandoffResponseError } from '../lib/handoffErrors'
import { isCompleteHandoffCode } from '../lib/handoffCode'
import { parseHandoffQr } from '../lib/handoffLink'
import type { HandoffCompleteRequest, HandoffCompletion, HandoffToken } from '../types'

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null
const readString = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value.trim() : null

function currentOrigin(): string | undefined {
  try { return typeof window !== 'undefined' && window.location ? window.location.origin : undefined } catch { return undefined }
}

function noteUnavailable(error: unknown): never {
  if (classifyHandoffError(error) === 'unavailable') markHandoffUnavailable()
  throw error
}

export function parseHandoffToken(value: unknown): HandoffToken {
  const data = asRecord(unwrapApiData<unknown>(value))
  const token = readString(data?.token)
  const code = readString(data?.code)?.toUpperCase() ?? null
  const url = readString(data?.url)
  const expiresAt = readString(data?.expires_at)
  // The QR must carry the handoff link for this token, never a bare item id.
  if (!token || !code || !isCompleteHandoffCode(code) || !url || !expiresAt ||
      Number.isNaN(Date.parse(expiresAt)) || parseHandoffQr(url, currentOrigin()) !== token) {
    throw new HandoffResponseError()
  }
  return { token, code, url, expiresAt }
}

export function parseHandoffCompletion(value: unknown): HandoffCompletion {
  const data = asRecord(unwrapApiData<unknown>(value))
  const itemId = readString(data?.item_id)
  const claimId = readString(data?.claim_id)
  const completedAt = readString(data?.completed_at)
  const method = data?.method
  if (data?.status !== 'completed' || !itemId || !claimId || !completedAt || (method !== 'qr' && method !== 'code')) {
    throw new HandoffResponseError()
  }
  return { itemId, claimId, completedAt, method }
}

export async function createHandoffToken(itemId: string, signal?: AbortSignal): Promise<HandoffToken> {
  try {
    const response = await apiRequest<unknown, { item_id: string }>('/handoff/tokens', {
      method: 'POST',
      body: { item_id: itemId },
      signal,
    })
    return parseHandoffToken(response)
  } catch (error) {
    return noteUnavailable(error)
  }
}

export function handoffRequestBody(request: HandoffCompleteRequest): { token: string } | { item_id: string; code: string } {
  return 'token' in request ? { token: request.token } : { item_id: request.itemId, code: request.code }
}

// A token or code works once. Sharing the in-flight request stops a double
// submit (or React StrictMode) from turning a success into "already used".
const inFlight = new Map<string, Promise<HandoffCompletion>>()

export function completeHandoff(request: HandoffCompleteRequest): Promise<HandoffCompletion> {
  const key = 'token' in request ? 't:' + request.token : 'c:' + request.itemId + ':' + request.code
  const existing = inFlight.get(key)
  if (existing) return existing
  const capture = beginInvestorAction()
  const pending = apiRequest<unknown, ReturnType<typeof handoffRequestBody>>('/handoff/complete', {
    method: 'POST',
    body: handoffRequestBody(request),
  }).then((response) => {
    const completed = parseHandoffCompletion(response)
    capture('item_rescued', { item_id: completed.itemId, source: 'listing', category: null, weight_kg: null, via_shop: false })
    return completed
  }, noteUnavailable)
  inFlight.set(key, pending)
  const release = () => { if (inFlight.get(key) === pending) inFlight.delete(key) }
  pending.then(release, release)
  return pending
}
