import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

// F-06: the donor item panel shows the activity points a completed exchange earns, not the old wallet reward.
const load = createLoader()

test('a completed exchange earns the donor 45 activity points', () => {
  const { DONOR_EXCHANGE_ACTIVITY_POINTS, formatActivityPoints } = load('src/features/gamification/activityPoints.ts')
  assert.equal(DONOR_EXCHANGE_ACTIVITY_POINTS, 45)
  assert.equal(formatActivityPoints(DONOR_EXCHANGE_ACTIVITY_POINTS), '45 pts')
})

test('the donor item panel is labelled activity points and no longer shows the wallet reward', () => {
  const panel = readSource('src/features/listings/ui/components/ListingOffcanvas.tsx')
  assert.match(panel, />ACTIVITY POINTS</)
  assert.match(panel, /formatActivityPoints\(DONOR_EXCHANGE_ACTIVITY_POINTS\)/)
  assert.doesNotMatch(panel, />REWARD</)
  assert.doesNotMatch(panel, /formatReward/)
})
