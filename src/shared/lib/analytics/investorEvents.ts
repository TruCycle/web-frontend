import { outwardPostcode } from '@/shared/utils/outwardPostcode'

type AnalyticsValue = string | number | boolean | null
type Validator<T> = (value: unknown) => T | undefined

function choice<const T extends readonly string[]>(values: T): Validator<T[number]> {
  return value => typeof value === 'string' && values.some(entry => entry === value)
    ? value as T[number] : undefined
}

function nullable<T>(validate: Validator<T>): Validator<T | null> {
  return value => value === null || value === undefined ? null : validate(value)
}

const boolean: Validator<boolean> = value => typeof value === 'boolean' ? value : undefined
const nonNegative: Validator<number> = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
const identifier: Validator<string> = value => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  ? value.toLowerCase() : undefined
const district: Validator<string | null> = value => outwardPostcode(value) || null

const categoryAliases: Readonly<Record<string, string>> = {
  furniture: 'furniture', electronics: 'electronics', clothing: 'clothing', books: 'books',
  appliances: 'appliances', outdoor: 'outdoor', toys: 'toys', other: 'other',
  kitchenware: 'appliances', 'books + media': 'books', 'kids + baby': 'toys',
  'garden + tools': 'outdoor', 'tech shelf': 'electronics',
}
// Never pass model/form free text through as an analytics category.
const category: Validator<string | null> = value => {
  if (typeof value !== 'string') return null
  const key = value.trim().toLowerCase()
  return Object.hasOwn(categoryAliases, key) ? categoryAliases[key] : null
}
const claimProperties = { item_id: identifier, has_message: nullable(boolean) } as const

const eventSchemas = {
  user_signed_up: { method: choice(['email', 'google']) },
  email_verified: {},
  user_logged_in: { method: choice(['email', 'google']) },
  user_logged_out: {},
  spot_photo_analysed: { outcome: choice(['success', 'error']), ai_category: category, duration_ms: nullable(nonNegative) },
  found_item_posted: {
    category, weight_kg: nullable(nonNegative), is_fly_tipped: boolean,
    postcode_district: district, ai_suggested_category: category, ai_category_kept: nullable(boolean),
  },
  found_item_claimed: claimProperties,
  found_item_claim_cancelled: claimProperties,
  found_item_status_changed: {
    item_id: identifier, status: choice(['available', 'claimed', 'picked_up', 'expired', 'gone', 'reported']),
    category, weight_kg: nullable(nonNegative),
  },
  item_rescued: {
    item_id: identifier, source: choice(['found_item', 'listing']), category,
    weight_kg: nullable(nonNegative), via_shop: boolean,
  },
  listing_claim_requested: { item_id: identifier },
  listing_claim_approved: { claim_id: identifier },
  partner_upgraded: { postcode_district: district },
  partner_shop_created: { postcode_district: district },
  partner_dropoff_confirmed: { item_id: identifier },
  partner_pickup_completed: { item_id: identifier },
} as const

export type InvestorEventName = keyof typeof eventSchemas
type SchemaProperties<T> = keyof T extends never ? Record<string, never> : {
  [K in keyof T]: T[K] extends Validator<infer V> ? V : never
}
export type AnalyticsEvents = { [E in InvestorEventName]: SchemaProperties<(typeof eventSchemas)[E]> }
export const investorEventNames = Object.keys(eventSchemas) as InvestorEventName[]

export interface SanitizedInvestorEvent {
  readonly name: InvestorEventName
  readonly properties: Record<string, AnalyticsValue>
}

/** Runtime boundary as callers/API/model data may bypass TypeScript. */
export function sanitizeInvestorEvent(name: unknown, input: unknown): SanitizedInvestorEvent | null {
  try {
    if (typeof name !== 'string' || !Object.hasOwn(eventSchemas, name) ||
      typeof input !== 'object' || input === null || Array.isArray(input)) return null
    const fields: Record<string, Validator<AnalyticsValue>> = eventSchemas[name as InvestorEventName]
    const source = input as Record<string, unknown>
    const properties: Record<string, AnalyticsValue> = {}
    for (const [key, validate] of Object.entries(fields)) {
      const value = validate(source[key])
      if (value === undefined) return null
      properties[key] = value
    }
    return { name: name as InvestorEventName, properties }
  } catch {
    // Optional analytics must not throw or log rejected payloads.
    return null
  }
}

const roles = ['customer', 'collector', 'facility', 'admin', 'finance', 'partner'] as const
export interface InvestorIdentity {
  readonly id: string
  readonly properties: {
    readonly roles: string[]
    readonly is_partner: boolean
    readonly postcode_district: string | null
  }
}

export function sanitizeInvestorIdentity(input: unknown): InvestorIdentity | null {
  try {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) return null
    const source = input as Record<string, unknown>
    const id = identifier(source.id)
    if (!id) return null
    const allowedRoles = Array.isArray(source.roles)
      ? [...new Set(source.roles.filter((role): role is string => typeof role === 'string' && roles.some(allowed => allowed === role)))].sort()
      : []
    return { id, properties: {
      roles: allowedRoles, is_partner: allowedRoles.includes('partner'),
      postcode_district: outwardPostcode(source.postcode) || null,
    } }
  } catch { return null }
}
