import type { DonorListingItem } from '@/features/listings/types'

export interface ListingRequestEntry {
  readonly id: string
  readonly name: string
  readonly statusLabel: string
}

export interface ListingRequestSummary {
  readonly count: number
  readonly countLabel: string
  readonly entries: readonly ListingRequestEntry[]
}

const STATUS_LABELS: Record<string, string> = {
  approved: 'Approved',
  pending: 'Pending',
  pending_approval: 'Pending',
  complete: 'Completed',
  completed: 'Completed',
  rejected: 'Rejected',
  declined: 'Rejected',
  cancelled: 'Cancelled',
  canceled: 'Cancelled',
}

function claimStatusLabel(status: string): string {
  const normalized = status.trim().toLowerCase()
  return STATUS_LABELS[normalized] ??
    normalized.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
}

/**
 * Every request on a donor's listing, in the API's order, when the API listed them all.
 * Returns null for the older single-claim response so callers keep today's view.
 */
export function listingRequestSummary(
  item: Pick<DonorListingItem, 'claims' | 'allClaimsListed'>,
): ListingRequestSummary | null {
  if (!item.allClaimsListed) {
    return null
  }

  const count = item.claims.length
  return {
    count,
    countLabel: `${count} request${count === 1 ? '' : 's'}`,
    entries: item.claims.map((claim) => ({
      id: claim.id,
      name: claim.collector?.name ?? 'Unknown collector',
      statusLabel: claimStatusLabel(claim.status),
    })),
  }
}
