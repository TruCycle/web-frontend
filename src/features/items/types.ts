import type { HandoffMethod } from '@/shared/utils/handoffCustody'
import type { PaginationMeta } from '@/shared/types/pagination'

export interface ItemImage {
  readonly url: string
  readonly altText: string | null
}

export interface BrowseItem {
  readonly id: string
  readonly title: string
  /** Donor's description; null when the API omits it or it is blank. */
  readonly description: string | null
  readonly category: string
  readonly condition: string
  readonly status: string
  readonly pickupOption: string
  readonly locationPrecision: 'approximate' | 'unavailable'
  readonly distanceKm: number | null
  readonly locationLabel: string
  readonly image: ItemImage | null
  readonly estimatedCo2SavedKg: number | null
  readonly ownerName: string
  readonly claimStatus: string | null
}

export interface ImpactMetrics {
  readonly totalCo2SavedKg: number | null
  readonly itemsExchanged: number
  readonly itemsDonated: number
  /** Account-wide completed claims as collector or donor; null when the API does not return it yet. */
  readonly completedExchanges: number | null
  readonly monthlyGoalProgressPercent: number | null
}

export interface WalletBalance {
  readonly balance: number
  readonly currency: string
}

export interface CollectedItem {
  readonly claimId: string
  readonly claimStatus: string
  readonly claimCreatedAt: string | null
  readonly claimApprovedAt: string | null
  readonly claimCompletedAt: string | null
  /** How the item was handed over (R3A-05); null when the API does not say. */
  readonly claimHandoffMethod: HandoffMethod | null
  readonly reward: number | null
  readonly rewardCurrency: string | null
  readonly item: {
    readonly id: string
    readonly title: string
    readonly category: string
    readonly condition: string
    readonly status: string
    readonly pickupOption: string
    readonly qrCode: string | null
    readonly image: ItemImage | null
    readonly ownerName: string
    /** The donor's user id, so the collector can review them after a completed handoff. */
    readonly ownerId: string | null
    readonly locationLabel: string
    readonly dropoffLocationId: string | null
  }
}

export interface QrScanResult {
  readonly accepted: boolean
  readonly duplicate: boolean
  readonly idempotencyKey: string | null
  readonly direction: 'in' | 'out'
}

export interface CollectedItemsResponse {
  readonly items: CollectedItem[]
  readonly pagination: PaginationMeta
}
