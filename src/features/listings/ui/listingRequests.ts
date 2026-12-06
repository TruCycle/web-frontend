import type { DonorListingItem } from '@/features/listings/types'
import { COMMUNITY_MEMBER_LABEL } from '@/shared/utils/publicName'

export interface ListingRequestEntry {
  readonly id: string
  readonly name: string
  readonly statusLabel: string
}

export interface ListingRequestSummary {
  /** Every claim, whatever its status. */
  readonly count: number
  readonly countLabel: string
  readonly listHeading: string
  /** Pending and approved requests only. */
  readonly activeCount: number
  readonly activeCountLabel: string | null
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

const ACTIVE_STATUSES = new Set(['approved', 'pending', 'pending_approval'])

/** Badge on the donor's request cards: a handed-over claim reads Completed, not Approved. */
export function requestPanelStatus(status: string): 'Pending' | 'Approved' | 'Completed' {
  const normalized = status.trim().toLowerCase()
  if (normalized === 'pending' || normalized === 'pending_approval') return 'Pending'
  if (normalized === 'complete' || normalized === 'completed') return 'Completed'
  return 'Approved'
}

function requestsLabel(count: number): string {
  return `${count} request${count === 1 ? '' : 's'}`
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
  const activeCount = item.claims.filter((claim) =>
    ACTIVE_STATUSES.has(claim.status.trim().toLowerCase())).length
  return {
    count,
    countLabel: requestsLabel(count),
    listHeading: `All requests (${count})`,
    activeCount,
    activeCountLabel: activeCount > 0 ? requestsLabel(activeCount) : null,
    entries: item.claims.map((claim) => ({
      id: claim.id,
      name: claim.collector?.name ?? COMMUNITY_MEMBER_LABEL,
      statusLabel: claimStatusLabel(claim.status),
    })),
  }
}

/** Suffix for a listing row's subtitle, e.g. " - 2 requests"; empty when nothing is active. */
export function listingRequestSuffix(
  item: Pick<DonorListingItem, 'claims' | 'allClaimsListed'>,
): string {
  const label = listingRequestSummary(item)?.activeCountLabel
  return label ? ` - ${label}` : ''
}

/**
 * The listings after the donor approved one request, so the list shows it straight away.
 * The approved claim leads, as in the API's order; the refetch that follows has the final say.
 */
export function withClaimApproved(
  listings: readonly DonorListingItem[],
  claimId: string,
  approvedAt: string | null,
): DonorListingItem[] {
  const target = listings.find((listing) => listing.claims.some((claim) => claim.id === claimId))
  if (!target) {
    return listings as DonorListingItem[]
  }

  return listings.map((listing) => {
    if (listing !== target) {
      return listing
    }
    const approved = listing.claims
      .filter((claim) => claim.id === claimId)
      .map((claim) => ({ ...claim, status: 'approved', approvedAt }))
    return {
      ...listing,
      claimStatus: 'approved',
      claims: [...approved, ...listing.claims.filter((claim) => claim.id !== claimId)],
    }
  })
}
