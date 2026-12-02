import { apiRequest } from '@/shared/lib/api/client'
import { unwrapApiData } from '@/shared/lib/api/envelope'
import { ApiError } from '@/shared/types/network'
import { normalizeFullUkPostcode } from '@/shared/utils/fullUkPostcode'

export const INVALID_POSTCODE_MESSAGE = 'Enter a valid UK postcode'

/** A full UK postcode in "E16 2RD" form, or null. */
export function normalizePickupPostcode(value: unknown): string | null {
  return normalizeFullUkPostcode(value)
}

export function needsProfilePostcodeSave(postcode: string, profilePostcode: string | null | undefined): boolean {
  return normalizeFullUkPostcode(postcode) !== normalizeFullUkPostcode(profilePostcode)
}

/** Saves only the postcode on the profile (PATCH /users/me/profile) and returns the stored value. */
export async function saveProfilePostcode(value: string): Promise<string> {
  const postcode = normalizeFullUkPostcode(value)
  if (!postcode) throw new ApiError(INVALID_POSTCODE_MESSAGE, 400)
  const response = await apiRequest<unknown, { postcode: string }>('/users/me/profile', {
    method: 'PATCH',
    body: { postcode },
  })
  const data = unwrapApiData<unknown>(response)
  const saved = typeof data === 'object' && data !== null ? (data as Record<string, unknown>).postcode : null
  return normalizeFullUkPostcode(saved) ?? postcode
}

/** The API answers 400 for a postcode it will not store; that belongs on the field. */
export function profilePostcodeFieldError(error: unknown): string | null {
  return error instanceof ApiError && error.statusCode === 400 ? INVALID_POSTCODE_MESSAGE : null
}
