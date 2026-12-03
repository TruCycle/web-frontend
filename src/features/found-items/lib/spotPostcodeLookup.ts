export interface SpotPostcodeLookup {
  /** Full postcode: sent with the post, never displayed. */
  readonly postcode: string
  /** Ward or district name for display, when the lookup has one. */
  readonly area: string | null
}

function readArea(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Reads a postcodes.io reverse-lookup payload. */
export function readPostcodeLookup(payload: unknown): SpotPostcodeLookup | null {
  if (typeof payload !== 'object' || payload === null || !('result' in payload)) return null
  const result = payload.result
  if (!Array.isArray(result) || typeof result[0] !== 'object' || result[0] === null) return null
  const first = result[0] as Record<string, unknown>
  if (typeof first.postcode !== 'string') return null
  const compact = first.postcode.replace(/\s/g, '').toUpperCase()
  if (!/^(?:GIR0AA|[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2})$/.test(compact)) return null
  return {
    postcode: `${compact.slice(0, -3)} ${compact.slice(-3)}`,
    area: readArea(first.admin_ward) ?? readArea(first.admin_district),
  }
}
