import type { CollectedItem } from '@/features/items/types'
import type { DonorListingItem } from '@/features/listings/types'

export interface ReviewTarget {
  readonly userId: string
  /** Public name only (first name or "Community member"). */
  readonly name: string
}

function isCompleted(status: string | null | undefined): boolean {
  const value = status?.toLowerCase()
  return value === 'complete' || value === 'completed'
}

/** The collector reviews the donor, once the handoff is complete. */
export function collectorReviewTarget(
  item: Pick<CollectedItem, 'claimStatus'> & { readonly item: Pick<CollectedItem['item'], 'ownerId' | 'ownerName'> },
): ReviewTarget | null {
  if (!isCompleted(item.claimStatus) || !item.item.ownerId) return null
  return { userId: item.item.ownerId, name: item.item.ownerName }
}

/** The donor reviews each collector whose handoff is complete. */
export function donorReviewTargets(listing: Pick<DonorListingItem, 'claims'>): ReviewTarget[] {
  return listing.claims
    .filter((claim) => isCompleted(claim.status) && claim.collector?.id)
    .map((claim) => ({ userId: claim.collector!.id, name: claim.collector!.name }))
}
