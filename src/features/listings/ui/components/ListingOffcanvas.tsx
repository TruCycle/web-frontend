import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { Button } from '@/shared/ui/button/Button'
import type { DonorListingItem, ListingClaim } from '@/features/listings/types'
import { classNames } from '@/shared/utils/classNames'
import { approveDonorListingClaim } from '@/features/listings/api/listingsApi'
import { createOrFindRoom } from '@/features/messaging/api/messagingApi'
import { useToast } from '@/shared/ui/toast/useToast'
import { donorListingStatusLabel } from '@/features/listings/ui/listingStatus'
import { listingRequestSummary, requestPanelStatus, withClaimApproved } from '@/features/listings/ui/listingRequests'
import { DONOR_EXCHANGE_ACTIVITY_POINTS, formatActivityPoints } from '@/features/gamification/activityPoints'
import { ReviewDialog } from '@/features/reviews/ui/ReviewDialog'
import { donorReviewTargets, type ReviewTarget } from '@/features/reviews/lib/reviewTargets'
import { COMMUNITY_MEMBER_LABEL } from '@/shared/utils/publicName'
import { custodyLine } from '@/shared/utils/handoffCustody'

type PanelView = 'details' | 'requests' | 'approved'

interface CollectorRequest {
  readonly id: string
  readonly collectorId: string | null
  readonly name: string
  readonly message: string
  readonly timeLabel: string
  readonly status: 'Pending' | 'Approved' | 'Completed'
  /** "Collected by QA · by QR code · 6 Dec 06:26" once handed over (R3A-05). */
  readonly custody: string | null
}

interface ListingOffcanvasProps {
  readonly isOpen: boolean
  readonly item: DonorListingItem | null
  readonly onClose: () => void
  /** Called once the API confirms an approval, so the list behind the panel can update. */
  readonly onClaimApproved?: (claimId: string) => void
}

function toInitials(name: string): string {
  const [first = '', second = ''] = name.split(' ')
  return `${first[0] ?? ''}${second[0] ?? ''}`.toUpperCase() || 'NA'
}

function toTitleCase(value: string): string {
  return value
    .split('_')
    .map((entry) => entry.charAt(0).toUpperCase() + entry.slice(1).toLowerCase())
    .join(' ')
}

function statusTone(status: DonorListingItem['status']): string {
  if (status === 'Active') {
    return 'bg-tc-brand-mint text-tc-brand-onMint'
  }

  if (status === 'Claimed') {
    return 'bg-amber-100 text-amber-900'
  }

  return 'bg-tc-brand-mintSoft text-tc-brand-ink'
}

function formatRelativeTime(value: string | null): string {
  if (!value) {
    return 'Recently'
  }

  const timestamp = Date.parse(value)
  if (Number.isNaN(timestamp)) {
    return 'Recently'
  }

  const elapsedMs = Date.now() - timestamp
  const elapsedMinutes = Math.max(1, Math.floor(elapsedMs / 60_000))
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes} minute${elapsedMinutes === 1 ? '' : 's'} ago`
  }

  const elapsedHours = Math.floor(elapsedMinutes / 60)
  if (elapsedHours < 24) {
    return `${elapsedHours} hour${elapsedHours === 1 ? '' : 's'} ago`
  }

  const elapsedDays = Math.floor(elapsedHours / 24)
  return `${elapsedDays} day${elapsedDays === 1 ? '' : 's'} ago`
}

function formatListedDate(value: string | null): string {
  if (!value) {
    return 'N/A'
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return 'N/A'
  }

  return date
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    .toUpperCase()
}

function isRejectedClaimStatus(status: string): boolean {
  const normalized = status.toLowerCase()
  return (
    normalized === 'rejected' ||
    normalized === 'declined' ||
    normalized === 'cancelled' ||
    normalized === 'canceled'
  )
}

function toCollectorRequest(item: DonorListingItem, claim: ListingClaim): CollectorRequest {
  const status = requestPanelStatus(claim.status)
  const name = claim.collector?.name ?? COMMUNITY_MEMBER_LABEL
  return {
    id: claim.id,
    collectorId: claim.collector?.id ?? null,
    name,
    message:
      claim.message ??
      `Interested in collecting "${item.title}".`,
    timeLabel: formatRelativeTime(
      claim.createdAt ?? claim.approvedAt ?? claim.completedAt,
    ),
    status,
    custody: status === 'Completed'
      ? custodyLine({ who: name, method: claim.handoffMethod, completedAt: claim.completedAt })
      : null,
  }
}

function splitRequests(item: DonorListingItem): {
  readonly pending: CollectorRequest[]
  readonly approved: CollectorRequest[]
} {
  return item.claims.reduce<{
    pending: CollectorRequest[]
    approved: CollectorRequest[]
  }>(
    (current, claim) => {
      if (isRejectedClaimStatus(claim.status)) {
        return current
      }

      const request = toCollectorRequest(item, claim)
      if (request.status === 'Pending') {
        current.pending.push(request)
      } else {
        current.approved.push(request)
      }
      return current
    },
    { pending: [], approved: [] },
  )
}

function CollectorCard({
  request,
  actionSlot,
}: {
  readonly request: CollectorRequest
  readonly actionSlot: ReactNode
}) {
  return (
    <div className="rounded-tc-md border border-tc-brand-line bg-white px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tc-brand-deep text-[13px] font-semibold text-white">
            {toInitials(request.name)}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-tc-brand-ink">{request.name}</p>
            <p className="break-words text-[13px] leading-5 text-tc-brand-body">{request.message}</p>
            <p className="mt-1 text-xs leading-4 text-tc-brand-muted">{request.timeLabel}</p>
            {request.custody ? (
              <p className="mt-1 text-xs font-medium text-tc-brand-body">{request.custody}</p>
            ) : null}
          </div>
        </div>
        <span
          className={classNames(
            'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
            request.status === 'Pending'
              ? 'bg-tc-brand-soft text-tc-brand-body'
              : 'bg-tc-brand-mintSoft text-tc-brand-deep',
          )}
        >
          {request.status}
        </span>
      </div>
      <div className="mt-3">{actionSlot}</div>
    </div>
  )
}

export function ListingOffcanvas({ isOpen, item, onClose, onClaimApproved }: ListingOffcanvasProps) {
  const navigate = useNavigate()
  const { success, error } = useToast()
  const [view, setView] = useState<PanelView>('details')
  const [pendingRequests, setPendingRequests] = useState<CollectorRequest[]>([])
  const [approvedRequests, setApprovedRequests] = useState<CollectorRequest[]>([])
  const [approvingRequestId, setApprovingRequestId] = useState<string | null>(null)
  const [openingChatRequestId, setOpeningChatRequestId] = useState<string | null>(null)
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null)
  // Approvals made in this panel, so "All requests" shows them before the list refetches.
  const [approvedHere, setApprovedHere] = useState<readonly string[]>([])

  useEffect(() => {
    if (!isOpen) {
      return
    }

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', onEscape)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onEscape)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, onClose])

  useEffect(() => {
    if (!item) {
      setPendingRequests([])
      setApprovedRequests([])
      return
    }

    const requests = splitRequests(item)
    setPendingRequests(requests.pending)
    setApprovedRequests(requests.approved)
    setApprovedHere([])
    setView('details')
  }, [item])

  const conditionLabel = useMemo(
    () => (item ? toTitleCase(item.condition) : ''),
    [item],
  )

  if (!isOpen || !item) {
    return null
  }

  const requestSummary = listingRequestSummary(
    approvedHere.reduce<DonorListingItem>(
      (current, claimId) => withClaimApproved([current], claimId, null)[0] ?? current,
      item,
    ),
  )

  const approveRequest = async (requestId: string) => {
    const request = pendingRequests.find((entry) => entry.id === requestId)
    if (!request) {
      return
    }

    try {
      setApprovingRequestId(requestId)
      await approveDonorListingClaim(request.id)
      setPendingRequests((currentPending) =>
        currentPending.filter((entry) => entry.id !== request.id),
      )
      setApprovedRequests((currentApproved) => [
        ...currentApproved,
        { ...request, status: 'Approved' },
      ])
      setApprovedHere((current) => [...current, request.id])
      onClaimApproved?.(request.id)
      success('Claim approved', `${request.name} can now coordinate the handoff.`)
    } catch {
      error('Approval failed', 'Unable to approve this claim right now.')
    } finally {
      setApprovingRequestId(null)
    }
  }

  const rejectRequest = (requestId: string) => {
    setPendingRequests((currentPending) =>
      currentPending.filter((entry) => entry.id !== requestId),
    )
  }

  const openCollectorChat = async (request: CollectorRequest) => {
    if (!request.collectorId) {
      error('Chat unavailable', 'Collector information is unavailable for this request.')
      return
    }

    try {
      setOpeningChatRequestId(request.id)
      const room = await createOrFindRoom(request.collectorId)
      onClose()
      navigate(`/messages?roomId=${encodeURIComponent(room.id)}`)
    } catch {
      error('Unable to open chat', 'Please try again in a moment.')
    } finally {
      setOpeningChatRequestId(null)
    }
  }

  const panelTitle =
    view === 'details'
      ? 'Item Details'
      : view === 'requests'
        ? 'Collector Requests'
        : 'Approved Collectors'
  const panelSubtitle =
    view === 'details'
      ? 'Review the full listing, manage collector requests, and keep track of hand-offs.'
      : item.title

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[180] bg-tc-brand-ink/55"
        onClick={onClose}
        aria-hidden
      />
      <aside className="fixed right-2 top-[72px] z-[181] h-[90vh] max-h-[calc(100vh-80px)] w-full max-w-[calc(100vw-16px)] rounded-tc-xl bg-white p-5 shadow-tc-dialog sm:right-10 sm:max-w-[600px] sm:p-6">
        <div className="flex h-full flex-col gap-5">
          <header className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold leading-6 text-tc-brand-ink">{panelTitle}</h2>
              <p className="mt-1 max-w-[58ch] text-sm leading-5 text-tc-brand-body">{panelSubtitle}</p>
            </div>
            <button
              type="button"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tc-brand-soft text-tc-brand-ink transition hover:bg-tc-brand-line"
              onClick={onClose}
              aria-label="Close listing panel"
            >
              <X size={20} />
            </button>
          </header>

          <hr />

          <div className="flex-1 overflow-y-auto">
            {view === 'details' ? (
              <div className="space-y-4">
                <div className="overflow-hidden rounded-tc-lg bg-tc-brand-soft">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.title} className="h-60 w-full object-cover" />
                  ) : (
                    <div className="flex h-60 items-center justify-center text-sm text-tc-brand-muted">
                      No image available
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xl font-semibold leading-7 tracking-[-0.015em] text-tc-brand-ink">{item.title}</h3>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="rounded-full bg-tc-brand-mintSoft px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-tc-brand-deep">
                      {conditionLabel}
                    </span>
                    <span className="text-sm text-tc-brand-body">{item.category}</span>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-tc-md bg-tc-brand-mintSoft p-3">
                    <p className="text-[11px] font-semibold tracking-[0.06em] text-tc-brand-body">LISTED</p>
                    <p className="mt-1 text-sm font-semibold text-tc-brand-ink">{formatListedDate(item.createdAt)}</p>
                  </div>
                  <div className="rounded-tc-md bg-tc-brand-mintSoft p-3">
                    <p className="text-[11px] font-semibold tracking-[0.06em] text-tc-brand-body">STATUS</p>
                    <p
                      className={classNames(
                        'mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold',
                        statusTone(item.status),
                      )}
                    >
                      {donorListingStatusLabel(item)}
                    </p>
                  </div>
                  <div className="rounded-tc-md bg-tc-brand-mintSoft p-3">
                    <p className="text-[11px] font-semibold tracking-[0.06em] text-tc-brand-body">ACTIVITY POINTS</p>
                    <p className="mt-1 inline-flex rounded-full border border-tc-brand-mintLine bg-white px-2.5 py-1 text-xs font-semibold text-tc-brand-ink">
                      {formatActivityPoints(DONOR_EXCHANGE_ACTIVITY_POINTS)}
                    </p>
                  </div>
                </div>

                {item.description ? (
                  <div className="space-y-1.5 border-t border-tc-brand-line pt-4">
                    <h4 className="text-xs font-semibold uppercase tracking-[0.06em] text-tc-brand-muted">Description</h4>
                    <p className="text-sm leading-6 text-tc-brand-ink">{item.description}</p>
                  </div>
                ) : null}

                {requestSummary ? (
                  <div className="space-y-2 border-t border-tc-brand-line pt-4">
                    <h4 className="text-xs font-semibold uppercase tracking-[0.06em] text-tc-brand-muted">{requestSummary.listHeading}</h4>
                    {requestSummary.count > 0 ? (
                      <ul className="space-y-1">
                        {requestSummary.entries.map((entry) => (
                          <li key={entry.id} className="text-sm leading-6 text-tc-brand-body">
                            {entry.name} - {entry.statusLabel}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm leading-6 text-tc-brand-body">No collector requests yet.</p>
                    )}
                    {donorReviewTargets(item).map((target) => (
                      <Button
                        key={target.userId}
                        variant="secondary"
                        className="w-full"
                        onClick={() => setReviewTarget(target)}
                      >
                        Leave a review for {target.name}
                      </Button>
                    ))}
                  </div>
                ) : null}

                <div className="space-y-3 pb-5 pt-1">
                  <Button variant="primary" className="w-full" onClick={() => setView('requests')}>
                    View Collector Requests
                  </Button>
                  <Button className="w-full" variant="secondary" onClick={onClose}>
                    Close
                  </Button>
                </div>
              </div>
            ) : null}

            {view === 'requests' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold leading-6 text-tc-brand-ink">
                    Pending Requests ({pendingRequests.length})
                  </h3>
                </div>

                {pendingRequests.length > 0 ? (
                  pendingRequests.map((request) => (
                    <CollectorCard
                      key={request.id}
                      request={request}
                      actionSlot={
                        <div className="flex flex-wrap gap-3">
                          <Button
                            variant="primary"
                            className="min-w-[130px]"
                            disabled={approvingRequestId === request.id}
                            onClick={() => {
                              void approveRequest(request.id)
                            }}
                          >
                            {approvingRequestId === request.id ? 'Approving...' : 'Approve'}
                          </Button>
                          <Button
                            className="min-w-[130px]"
                            variant="secondary"
                            onClick={() => rejectRequest(request.id)}
                          >
                            Reject
                          </Button>
                        </div>
                      }
                    />
                  ))
                ) : (
                  <div className="rounded-tc-md border border-dashed border-tc-brand-control bg-white px-4 py-3.5 text-sm text-tc-brand-body">
                    No pending collector requests for this listing.
                  </div>
                )}

                <div className="flex flex-wrap gap-3 pt-2">
                  <Button variant="secondary" onClick={() => setView('details')}>
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => setView('approved')}
                    disabled={approvedRequests.length === 0}
                  >
                    View Approved Collectors
                  </Button>
                </div>
              </div>
            ) : null}

            {view === 'approved' ? (
              <div className="space-y-4">
                <h3 className="text-base font-semibold leading-6 text-tc-brand-ink">
                  Approved Collectors ({approvedRequests.length})
                </h3>
                {approvedRequests.length > 0 ? (
                  approvedRequests.map((request) => (
                    <CollectorCard
                      key={request.id}
                      request={request}
                      actionSlot={
                        <Button
                          variant="primary"
                          className="w-full"
                          disabled={openingChatRequestId === request.id || !request.collectorId}
                          onClick={() => {
                            void openCollectorChat(request)
                          }}
                        >
                          {openingChatRequestId === request.id ? 'Opening chat...' : 'Chat'}
                        </Button>
                      }
                    />
                  ))
                ) : (
                  <div className="rounded-tc-md border border-dashed border-tc-brand-control bg-white px-4 py-3.5 text-sm text-tc-brand-body">
                    No approved collectors yet.
                  </div>
                )}

                <div className="flex flex-wrap gap-3 pt-2">
                  <Button variant="secondary" onClick={() => setView('requests')}>
                    Back
                  </Button>
                  <Button onClick={onClose}>Close</Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </aside>
      <ReviewDialog target={reviewTarget} onClose={() => setReviewTarget(null)} onSubmitted={() => success('Review sent', 'Thank you for reviewing this handoff.')} />
    </>,
    document.body,
  )
}
