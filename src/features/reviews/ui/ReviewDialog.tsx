import { useEffect, useId, useState } from 'react'
import { Star } from 'lucide-react'
import { Modal } from '@/shared/ui/modal/Modal'
import { Button } from '@/shared/ui/button/Button'
import { ApiError } from '@/shared/types/network'
import { REVIEW_COMMENT_MAX, submitReview } from '@/features/reviews/api/reviewsApi'
import type { ReviewTarget } from '@/features/reviews/lib/reviewTargets'

interface ReviewDialogProps {
  readonly target: ReviewTarget | null
  readonly onClose: () => void
  readonly onSubmitted?: () => void
}

function errorMessage(error: unknown): string {
  // 403 carries the server's own reason: no completed handoff yet, or already reviewed.
  if (error instanceof ApiError && error.statusCode === 403 && error.message) return error.message
  if (error instanceof Error && /rating/i.test(error.message)) return error.message
  return 'Your review could not be sent. Please try again.'
}

export function ReviewDialog({ target, onClose, onSubmitted }: ReviewDialogProps) {
  const commentId = useId()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setRating(0)
    setComment('')
    setError(null)
  }, [target?.userId])

  const send = async () => {
    if (!target) return
    try {
      setIsSending(true)
      setError(null)
      await submitReview({ targetUserId: target.userId, rating, comment })
      onSubmitted?.()
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setIsSending(false)
    }
  }

  return (
    <Modal isOpen={Boolean(target)} onClose={isSending ? () => {} : onClose} position="center" ariaLabel="Leave a review">
      <div className="flex flex-col gap-4 p-6">
        <h2 className="text-xl font-semibold tracking-[-0.015em] text-tc-brand-ink">Review {target?.name ?? 'this member'}</h2>
        <div role="radiogroup" aria-label="Rating" className="flex gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} star${value === 1 ? '' : 's'}`}
              onClick={() => setRating(value)}
              className="rounded p-1 text-amber-500"
            >
              <Star size={28} fill={value <= rating ? 'currentColor' : 'none'} />
            </button>
          ))}
        </div>
        <label htmlFor={commentId} className="text-sm font-medium text-tc-brand-body">Comment (optional)</label>
        <textarea
          id={commentId}
          value={comment}
          maxLength={REVIEW_COMMENT_MAX}
          onChange={(event) => setComment(event.target.value)}
          rows={4}
          className="rounded-tc-md border border-tc-brand-control p-3 text-sm text-tc-brand-ink"
        />
        {error ? <p role="alert" className="text-sm text-tc-brand-danger">{error}</p> : null}
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={onClose} disabled={isSending}>Not now</Button>
          <Button className="flex-1" onClick={() => void send()} disabled={rating === 0 || isSending}>
            {isSending ? 'Sending…' : 'Send review'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
