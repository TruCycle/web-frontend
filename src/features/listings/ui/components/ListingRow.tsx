import { useState, type RefObject } from 'react'
import { QrCode } from 'lucide-react'
import { Button } from '@/shared/ui/button/Button'
import { ItemRowCard } from '@/shared/ui/item/ItemRowCard'
import { ConfirmDialog } from '@/shared/ui/modal/ConfirmDialog'
import type { DonorListingItem, ListingStatus } from '@/features/listings/types'
import { donorListingStatusLabel } from '@/features/listings/ui/listingStatus'
import { listingRequestSuffix } from '@/features/listings/ui/listingRequests'

function statusTone(status: ListingStatus): 'active' | 'claimed' | 'collected' {
  if (status === 'Active') return 'active'
  if (status === 'Claimed') return 'claimed'
  return 'collected'
}

interface ListingRowProps {
  readonly item: DonorListingItem
  readonly removingId: string | null
  readonly onOpenActive: (item: DonorListingItem) => void
  readonly onOpenDetails: (item: DonorListingItem) => void
  readonly onOpenQr?: (item: DonorListingItem) => void
  readonly showQrAction?: boolean
  readonly onShowHandoffCode?: (item: DonorListingItem) => void
  readonly showHandoffAction?: boolean
  readonly onRemove: (listingId: string) => void | Promise<unknown>
  /** Focused after removal, since this row (and its Remove button) is gone. */
  readonly restoreFocusRef?: RefObject<HTMLElement | null>
}

export function ListingRow({
  item,
  removingId,
  onOpenActive,
  onOpenDetails,
  onOpenQr,
  showQrAction = false,
  onShowHandoffCode,
  showHandoffAction = false,
  onRemove,
  restoreFocusRef,
}: ListingRowProps) {
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false)
  const requestCount = listingRequestSuffix(item)
  const handoffAction = showHandoffAction && onShowHandoffCode ? (
    <Button variant="primary" onClick={() => onShowHandoffCode(item)}>
      Show handoff code
    </Button>
  ) : null
  const actions =
    item.status === 'Active' ? (
      <>
        {handoffAction}
        <Button className="border border-tc-brand-control !bg-white !text-tc-brand-deep ring-0 hover:!bg-tc-brand-soft" onClick={() => onOpenActive(item)}>
          View
        </Button>
        <Button
          variant="danger"
          disabled={removingId === item.id}
          onClick={() => setIsConfirmingRemove(true)}
        >
          {removingId === item.id ? 'Removing...' : 'Remove'}
        </Button>
      </>
  ) : (
      <>
        {handoffAction}
        {showQrAction && onOpenQr ? (
          <Button
            variant="primary"
            className="h-11 w-11 rounded-tc-md p-0"
            onClick={() => onOpenQr(item)}
            aria-label="Open item QR code"
            title="Open item QR code"
          >
            <QrCode size={22} />
          </Button>
        ) : null}
        <Button onClick={() => onOpenDetails(item)}>
          View Details
        </Button>
      </>
    )

  return (
    <>
      <ItemRowCard
        title={item.title}
        subtitle={`${item.category} - Condition: ${item.condition} - ${item.meta}${requestCount}`}
        statusLabel={donorListingStatusLabel(item)}
        statusTone={statusTone(item.status)}
        imageUrl={item.imageUrl}
        imageAlt={item.title}
        actions={actions}
      />
      <ConfirmDialog
        isOpen={isConfirmingRemove}
        title="Remove listing?"
        message={`"${item.title}" will be taken down and collectors will no longer see it.`}
        confirmLabel="Remove listing"
        isConfirming={removingId === item.id}
        restoreFocusRef={restoreFocusRef}
        onCancel={() => setIsConfirmingRemove(false)}
        onConfirm={() => {
          // The dialog stays open (busy) until the request settles; failures are reported by the caller.
          void Promise.resolve(onRemove(item.id))
            .catch(() => undefined)
            .finally(() => setIsConfirmingRemove(false))
        }}
      />
    </>
  )
}
