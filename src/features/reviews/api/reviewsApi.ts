import { apiRequest } from '@/shared/lib/api/client'

export interface ReviewInput {
  readonly targetUserId: string
  /** Whole stars, 1 to 5. */
  readonly rating: number
  readonly comment?: string
}

export const REVIEW_COMMENT_MAX = 1000

/** The server only accepts a review after a completed handoff with that person (one per pair). */
export async function submitReview(input: ReviewInput): Promise<void> {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    throw new Error('Choose a rating from 1 to 5 stars.')
  }
  const comment = input.comment?.trim().slice(0, REVIEW_COMMENT_MAX)
  await apiRequest<unknown, { target_user_id: string; rating: number; comment?: string }>('/reviews', {
    method: 'POST',
    body: { target_user_id: input.targetUserId, rating: input.rating, ...(comment ? { comment } : {}) },
  })
}
