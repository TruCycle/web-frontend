// D1 stopgap: collection by QR does not work for exchange (home pickup)
// handoffs, so exchange items must not offer a handoff QR. They complete via
// manual "Confirm collection" instead. Donation drop-off items keep the shop QR.

const normalize = (value: string | null | undefined): string => (value ?? '').toLowerCase()

export function showsHandoffQr(pickupOption: string | null | undefined): boolean {
  return normalize(pickupOption) !== 'exchange'
}

interface DonorListingQrInput {
  readonly pickupOption: string
  readonly status: string
  readonly qrCode: string | null
}

export function shouldShowDonorListingQrAction(item: DonorListingQrInput): boolean {
  if (!item.qrCode || !showsHandoffQr(item.pickupOption)) {
    return false
  }

  const pickupOption = normalize(item.pickupOption)
  return (pickupOption === 'donate' || pickupOption === 'donor') && item.status !== 'Active'
}

interface CollectedItemHandoffInput {
  readonly claimStatus: string
  readonly item: {
    readonly pickupOption: string
    readonly qrCode: string | null
  }
}

export function shouldShowCollectorQrPreview(item: CollectedItemHandoffInput): boolean {
  return (
    normalize(item.claimStatus) === 'approved' &&
    normalize(item.item.pickupOption) === 'donate' &&
    Boolean(item.item.qrCode)
  )
}

export function canConfirmCollectionManually(item: CollectedItemHandoffInput): boolean {
  return normalize(item.claimStatus) === 'approved' && normalize(item.item.pickupOption) === 'exchange'
}
