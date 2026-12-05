// Which rows offer the D1 handoff actions. Both need an approved claim on an
// exchange (home pickup) item. Donate items keep the shop drop-off QR: the
// backend binds their tokens to the shop, and there is no shop redeem screen,
// so a donate claimant would only ever see "wrong account".
const handoffPickupOptions = new Set(['exchange'])
const normalize = (value: string | null | undefined): string => (value ?? '').trim().toLowerCase()

interface DonorListingInput {
  readonly pickupOption: string
  readonly claimStatus: string | null
  readonly claims: readonly { readonly status: string }[]
}

interface CollectorClaimInput {
  readonly claimStatus: string
  readonly item: { readonly pickupOption: string }
}

export function canShowHandoffCode(listing: DonorListingInput): boolean {
  const approved = normalize(listing.claimStatus) === 'approved' ||
    listing.claims.some((claim) => normalize(claim.status) === 'approved')
  return approved && handoffPickupOptions.has(normalize(listing.pickupOption))
}

export function canScanToCollect(claim: CollectorClaimInput): boolean {
  return normalize(claim.claimStatus) === 'approved' && handoffPickupOptions.has(normalize(claim.item.pickupOption))
}
