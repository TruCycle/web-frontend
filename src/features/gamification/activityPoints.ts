/**
 * Activity points a donor earns for each completed exchange.
 * Matches EXCHANGE_COMPLETE_DONOR_POINTS in the backend gamification service; change both together.
 */
export const DONOR_EXCHANGE_ACTIVITY_POINTS = 45

export function formatActivityPoints(points: number): string {
  return `${Math.trunc(points)} pts`
}
