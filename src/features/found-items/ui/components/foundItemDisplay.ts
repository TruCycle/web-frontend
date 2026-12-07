import { formatRelativeTime } from '@/shared/utils/formatRelativeTime'
import type { FoundItem } from '../../types'
import { formatOutwardArea, outwardPostcode } from '../../lib/foundItemLocation'

export function formatFoundItemLocationSummary(item: Pick<FoundItem, 'location'>): string {
  if (item.location.precision !== 'exact') {
    const area = outwardPostcode(item.location.postcode)
    return item.location.precision === 'approximate'
      ? area ? `Approximate area · ${area}` : 'Approximate area'
      : area ? `Area ${area} · map location unavailable` : 'Location unavailable'
  }
  // Owner view: outward postcode and area only, never the street address or pin.
  return formatOutwardArea(item.location.postcode, item.location.neighborhood) || 'Location pending'
}

export function formatFoundItemAttribution(item: Pick<FoundItem, 'poster' | 'postedAt'>): string {
  return `Spotted by ${item.poster.name} · ${formatRelativeTime(item.postedAt)}`
}
