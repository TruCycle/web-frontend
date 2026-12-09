import { useRef, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/shared/ui/button/Button'
import { ListItemDialog } from '@/shared/ui/modal/ListItemDialog'
import { ItemQrCodeDialog } from '@/shared/ui/modal/ItemQrCodeDialog'
import { shouldShowDonorListingQrAction } from '@/features/items/lib/handoffQr'
import { ListingsLoadingState } from '@/features/listings/ui/components/ListingsLoadingState'
import { ListingRow } from '@/features/listings/ui/components/ListingRow'
import { ListingOffcanvas } from '@/features/listings/ui/components/ListingOffcanvas'
import { useDonorListings } from '@/features/listings/hooks/useDonorListings'
import type { DonorListingItem } from '@/features/listings/types'
import { useToast } from '@/shared/ui/toast/useToast'
import { NewItemButton } from '@/shared/ui/button/NewItemButton'
import { PaginationControls } from '@/shared/ui/pagination/PaginationControls'
import { useHandoffV2 } from '@/features/handoff/hooks/useHandoffV2'
import { handoffV2Built } from '@/features/handoff/lib/handoffAvailability'
import { canShowHandoffCode } from '@/features/handoff/lib/handoffEligibility'
import { HandoffCodeDialog } from '@/features/handoff/ui/HandoffCodeDialog'

export default function YourListingsPage() {
  const { success, error: toastError } = useToast()
  const {
    listings,
    isLoading,
    error,
    removingId,
    removeListing,
    reload,
    currentPage,
    totalPages,
    canGoPrevious,
    canGoNext,
    previousPage,
    nextPage,
    goToPage,
    markClaimApproved,
  } = useDonorListings({ enabled: true, limit: 6 })
  const [selectedListing, setSelectedListing] = useState<DonorListingItem | null>(null)
  const [selectedQrListing, setSelectedQrListing] = useState<DonorListingItem | null>(null)
  const [isListItemDialogOpen, setIsListItemDialogOpen] = useState(false)
  const handoffV2 = useHandoffV2()
  const [handoffListing, setHandoffListing] = useState<DonorListingItem | null>(null)
  const listingsHeadingRef = useRef<HTMLHeadingElement>(null)

  const hasListings = listings.length > 0

  const handleRemoveListing = async (listingId: string) => {
    try {
      await removeListing(listingId)
      success('Listing removed', 'The item listing has been removed successfully.')
    } catch {
      toastError('Remove failed', 'Unable to remove listing right now.')
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-semibold leading-9 tracking-[-0.02em] text-tc-brand-ink">My Listed Items</h1>
          <p className="mt-1 text-base leading-6 text-tc-brand-body">Manage active, claimed and completed donor listings.</p>
        </div>
        <NewItemButton onClick={() => setIsListItemDialogOpen(true)} />
      </div>

      {error ? <p className="rounded-tc-md border border-tc-brand-dangerLine bg-tc-brand-dangerSoft px-4 py-3 text-sm text-tc-brand-danger">{error}</p> : null}

      {isLoading ? (
        <div className="rounded-tc-lg border border-tc-brand-line bg-white p-4 sm:p-6">
          <ListingsLoadingState count={3} showHeading />
        </div>
      ) : !hasListings ? (
        <div className="rounded-tc-lg border border-tc-brand-line bg-white px-6 py-12 text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-tc-brand-mintSoft text-tc-brand-deep">
            <Plus size={24} />
          </div>
          <p className="mt-3 text-lg font-semibold leading-7 text-tc-brand-ink">Your listed items will be displayed here</p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <NewItemButton onClick={() => setIsListItemDialogOpen(true)} />
            <Button
              variant="secondary"
              className="h-11 w-11 p-0"
              aria-label="Refresh listings"
              title="Refresh listings"
              onClick={() => {
                void reload()
              }}
            >
              <RefreshCw size={18} />
            </Button>
          </div>
        </div>
      ) : (
        <div className="relative space-y-3 rounded-tc-lg border border-tc-brand-line bg-white p-4 sm:p-6">
          <h2 ref={listingsHeadingRef} tabIndex={-1} className="text-xl font-semibold leading-7 tracking-[-0.015em] text-tc-brand-ink">Your Listings</h2>
          {listings.map((item) => (
            <ListingRow
              key={item.id}
              item={item}
              removingId={removingId}
              onOpenActive={setSelectedListing}
              onOpenDetails={setSelectedListing}
              onOpenQr={setSelectedQrListing}
              showQrAction={shouldShowDonorListingQrAction(item)}
              showHandoffAction={handoffV2 && canShowHandoffCode(item)}
              onShowHandoffCode={setHandoffListing}
              onRemove={handleRemoveListing}
              restoreFocusRef={listingsHeadingRef}
            />
          ))}

          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            canGoPrevious={canGoPrevious}
            canGoNext={canGoNext}
            onPrevious={previousPage}
            onNext={nextPage}
            onPageChange={goToPage}
          />

          <ListingOffcanvas
            key={selectedListing?.id ?? 'closed'}
            isOpen={Boolean(selectedListing)}
            item={selectedListing}
            onClose={() => setSelectedListing(null)}
            onClaimApproved={markClaimApproved}
          />

          <ItemQrCodeDialog
            isOpen={Boolean(selectedQrListing)}
            onClose={() => setSelectedQrListing(null)}
            itemTitle={selectedQrListing?.title ?? 'Item'}
            qrCodeUrl={selectedQrListing?.qrCode ?? null}
          />
        </div>
      )}

      {handoffV2Built ? (
        <HandoffCodeDialog
          isOpen={Boolean(handoffListing)}
          onClose={() => setHandoffListing(null)}
          itemId={handoffListing?.id ?? null}
          itemTitle={handoffListing?.title ?? 'Item'}
        />
      ) : null}

      <ListItemDialog
        isOpen={isListItemDialogOpen}
        onClose={() => {
          setIsListItemDialogOpen(false)
          void reload()
        }}
      />
    </div>
  )
}
