export type DashboardStatKey = 'listed' | 'completed' | 'points'

export interface DashboardStatInput {
  readonly role: 'donor' | 'collector' | 'spotter'
  /** True while the role's count requests are in flight. */
  readonly isLoading: boolean
  /** Donor: total listings from /items/me/listed (null when the request failed). */
  readonly listedTotal: number | null
  /** Donor: /items/me/impact counts (undefined while loading, null when failed). */
  readonly donorImpact: { readonly itemsExchanged: number; readonly itemsDonated: number } | null | undefined
  /** Collector: completed claims total from /items/me/collected (null when failed). */
  readonly collectorCompleted: number | null
  /** /items/me/impact completed_exchanges (collector or donor); preferred when present. */
  readonly accountCompletedExchanges?: number | null
  readonly points: number | null
  readonly isLoadingPoints: boolean
}

export interface DashboardStatTile {
  readonly key: DashboardStatKey
  readonly label: string
  readonly value: string
}

function isCount(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function tile(key: DashboardStatKey, label: string, count: number | null | undefined, isLoading: boolean, suffix = ''): DashboardStatTile | null {
  if (isLoading) return { key, label, value: '-' }
  // A figure we could not load is left out rather than shown as a placeholder.
  return isCount(count) ? { key, label, value: `${Math.trunc(count)}${suffix}` } : null
}

/** Dashboard tiles show real counts only: no carbon estimates and no "Unavailable" tiles. */
export function buildDashboardStatTiles(input: DashboardStatInput): DashboardStatTile[] {
  const fallback = input.role === 'donor'
    ? input.donorImpact ? input.donorImpact.itemsExchanged + input.donorImpact.itemsDonated : null
    : input.collectorCompleted
  const completed = isCount(input.accountCompletedExchanges) ? input.accountCompletedExchanges : fallback
  const tiles = [
    input.role === 'donor' ? tile('listed', 'Items listed', input.listedTotal, input.isLoading) : null,
    tile('completed', 'Completed exchanges', completed, input.isLoading),
    tile('points', 'Earned activity points', input.points, input.isLoading || input.isLoadingPoints, ' pts'),
  ]
  return tiles.filter((entry): entry is DashboardStatTile => entry !== null)
}
