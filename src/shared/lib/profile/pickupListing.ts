import {
  INVALID_POSTCODE_MESSAGE,
  needsProfilePostcodeSave,
  normalizePickupPostcode,
  profilePostcodeFieldError,
} from './profilePostcode'

interface PickupShop {
  readonly id: string
  readonly address: string
  readonly postcode: string
}

interface PickupInput {
  readonly locationType: 'address' | 'shop'
  /** What the donor typed in "Your postcode"; null when the field was not edited. */
  readonly postcodeInput: string | null
  readonly profilePostcode: string | null | undefined
  readonly addressLine: string
  readonly shop: PickupShop | null
}

export interface PickupLocation {
  readonly address_line: string
  readonly postcode: string
  readonly pickup_option: 'exchange' | 'donate'
  readonly dropoff_location_id: string | undefined
}

export type PickupPlan =
  | { readonly ok: true; readonly location: PickupLocation; readonly postcodeToSave: string | null }
  | { readonly ok: false; readonly field: 'postcode' | 'form'; readonly message: string }

/** Where the item is collected from, and whether the typed postcode should be saved to the profile. */
export function planPickupLocation(input: PickupInput): PickupPlan {
  if (input.locationType === 'shop') {
    if (!input.shop) return { ok: false, field: 'form', message: 'Please search and select a partner shop.' }
    const addressLine = input.shop.address.trim()
    const postcode = input.shop.postcode.trim()
    if (!addressLine || !postcode) return { ok: false, field: 'form', message: 'Pickup location details are incomplete.' }
    return {
      ok: true,
      location: { address_line: addressLine, postcode, pickup_option: 'donate', dropoff_location_id: input.shop.id },
      postcodeToSave: null,
    }
  }

  const postcode = normalizePickupPostcode(input.postcodeInput ?? input.profilePostcode ?? '')
  if (!postcode) return { ok: false, field: 'postcode', message: INVALID_POSTCODE_MESSAGE }
  const addressLine = input.addressLine.trim()
  if (!addressLine) return { ok: false, field: 'form', message: 'Please provide your pickup address line.' }
  return {
    ok: true,
    location: { address_line: addressLine, postcode, pickup_option: 'exchange', dropoff_location_id: undefined },
    postcodeToSave: needsProfilePostcodeSave(postcode, input.profilePostcode) ? postcode : null,
  }
}

export type PickupPostcodeSave =
  | { readonly kind: 'saved'; readonly postcode: string }
  | { readonly kind: 'field-error'; readonly message: string }
  | { readonly kind: 'not-saved' }

interface SaveDependencies {
  readonly save: (postcode: string) => Promise<string>
  /** Reloads the signed-in user so other screens use the new postcode. */
  readonly refreshUser: () => Promise<void>
}

/**
 * Saves the typed postcode to the profile before the item is created. It stays
 * saved even if creating the item then fails.
 */
export async function savePickupPostcode(postcode: string, { save, refreshUser }: SaveDependencies): Promise<PickupPostcodeSave> {
  let saved: string
  try {
    saved = await save(postcode)
  } catch (error) {
    const message = profilePostcodeFieldError(error)
    return message ? { kind: 'field-error', message } : { kind: 'not-saved' }
  }
  try {
    await refreshUser()
  } catch {
    // The profile is saved; other screens pick it up on the next session check.
  }
  return { kind: 'saved', postcode: saved }
}
