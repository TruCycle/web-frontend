// R3A-05: how and when an item was handed over, as the API records it
// (claim handoff_method / claim_handoff_method, plus the completion time).

export type HandoffMethod = 'qr' | 'code' | 'manual' | 'scan'

const METHOD_LABELS: Record<HandoffMethod, string> = {
  qr: 'by QR code',
  code: 'by typed code',
  manual: 'by manual confirm',
  scan: 'by shop scan',
}

/** The API's handoff method, or null when it is absent or not one we know. */
export function readHandoffMethod(value: unknown): HandoffMethod | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim().toLowerCase()
  return Object.hasOwn(METHOD_LABELS, normalized) ? (normalized as HandoffMethod) : null
}

/** Custody times are always shown in UK time, whatever the viewer's own zone. */
const UK_TIME_ZONE = 'Europe/London'

/** "6 Dec 06:26 GMT" (or "BST" in summer) in UK time, or null for a missing or bad time. */
export function formatHandoffTime(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    timeZone: UK_TIME_ZONE, timeZoneName: 'short',
  }).formatToParts(date)
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? ''
  return `${part('day')} ${part('month')} ${part('hour')}:${part('minute')} ${part('timeZoneName')}`
}

interface CustodyLineInput {
  /** Collector display name as already shown, or "you" on the collector's own view. */
  readonly who: string
  readonly method: HandoffMethod | null
  readonly completedAt: string | null
}

/** "Collected by QA · by QR code · 6 Dec 06:26 GMT"; the method and time are left out when unknown. */
export function custodyLine({ who, method, completedAt }: CustodyLineInput): string {
  const parts = [`Collected by ${who}`]
  if (method) parts.push(METHOD_LABELS[method])
  const time = formatHandoffTime(completedAt)
  if (time) parts.push(time)
  return parts.join(' · ')
}
