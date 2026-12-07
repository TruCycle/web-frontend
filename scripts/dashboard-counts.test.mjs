import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { createLoader, readSource, root } from './ts-module-loader.mjs'

const load = createLoader()
const stats = () => load('src/features/home/lib/dashboardStats.ts')
const base = { isLoading: false, listedTotal: 7, donorImpact: null, collectorCompleted: null, points: 40, isLoadingPoints: false }
const values = (tiles) => Object.fromEntries(tiles.map(tile => [tile.label, tile.value]))

test('donor completed exchanges use the account-wide impact counts', () => {
  const tiles = stats().buildDashboardStatTiles({ ...base, role: 'donor', donorImpact: { itemsExchanged: 3, itemsDonated: 2 } })
  assert.deepEqual(values(tiles), { 'Items listed': '7', 'Completed exchanges': '5', 'Earned activity points': '40 pts' })
})

test('collector completed exchanges use the completed-claim total', () => {
  const tiles = stats().buildDashboardStatTiles({ ...base, role: 'collector', collectorCompleted: 4 })
  assert.deepEqual(values(tiles), { 'Completed exchanges': '4', 'Earned activity points': '40 pts' })
})

test('zero is a real count and is shown', () => {
  const tiles = stats().buildDashboardStatTiles({ ...base, role: 'collector', collectorCompleted: 0, points: 0 })
  assert.deepEqual(values(tiles), { 'Completed exchanges': '0', 'Earned activity points': '0 pts' })
})

test('loading tiles show a dash; failed figures hide their tile instead of saying Unavailable', () => {
  const loading = stats().buildDashboardStatTiles({ ...base, role: 'donor', isLoading: true, donorImpact: undefined, isLoadingPoints: true })
  assert.ok(loading.length > 0 && loading.every(tile => tile.value === '-'))
  const failed = stats().buildDashboardStatTiles({ ...base, role: 'donor', listedTotal: null, donorImpact: null, points: null })
  assert.equal(failed.length, 0)
  const collectorFailed = stats().buildDashboardStatTiles({ ...base, role: 'collector', collectorCompleted: null })
  assert.deepEqual(values(collectorFailed), { 'Earned activity points': '40 pts' })
})

test('no dashboard tile is a carbon estimate or a placeholder', () => {
  for (const role of ['donor', 'collector', 'spotter']) {
    const tiles = stats().buildDashboardStatTiles({ ...base, role, donorImpact: { itemsExchanged: 0, itemsDonated: 0 }, collectorCompleted: 0 })
    for (const tile of tiles) {
      assert.doesNotMatch(tile.label + tile.value, /co2|kg|unavailable/i)
      assert.match(tile.value, /^\d+( pts)?$/)
    }
  }
})

test('dashboard and impact pages render no CO2e or Unavailable tiles', () => {
  for (const file of ['src/features/home/ui/Dashboard.tsx', 'src/features/gamification/ui/AchievementsPage.tsx',
    'src/features/gamification/ui/components/CarbonLedgerPanel.tsx']) {
    const source = readSource(file)
    assert.doesNotMatch(source, /CO2|co2e?TotalKg|totalCo2/i, file)
    assert.doesNotMatch(source, /'Unavailable'/, file)
  }
  assert.equal(fs.existsSync(path.join(root, 'src/features/home/ui/components/DonorEnvironmentalImpactCard.tsx')), false)
})

test('account-wide completed_exchanges, when the API returns it, wins for donors and collectors', () => {
  const donor = stats().buildDashboardStatTiles({ ...base, role: 'donor', donorImpact: { itemsExchanged: 3, itemsDonated: 2 }, accountCompletedExchanges: 9 })
  assert.equal(values(donor)['Completed exchanges'], '9')
  const collector = stats().buildDashboardStatTiles({ ...base, role: 'collector', collectorCompleted: 4, accountCompletedExchanges: 9 })
  assert.equal(values(collector)['Completed exchanges'], '9')
  const fallback = stats().buildDashboardStatTiles({ ...base, role: 'collector', collectorCompleted: 4, accountCompletedExchanges: null })
  assert.equal(values(fallback)['Completed exchanges'], '4')
})

test('impact decoder reads completed_exchanges and degrades to null on the live API without it', async () => {
  let response
  const api = createLoader({ '@/shared/lib/analytics/posthogAnalytics': { beginInvestorAction: () => () => {} }, '@/shared/lib/api/client': { apiRequest: async () => response } })('src/features/items/api/itemsApi.ts')
  response = { data: { total_co2_saved_kg: 1, items_exchanged: 3, items_donated: 2, completed_exchanges: 9 } }
  assert.equal((await api.fetchImpactMetrics()).completedExchanges, 9)
  for (const value of [undefined, null, -1, 'nine']) {
    response = { data: { items_exchanged: 3, items_donated: 2, completed_exchanges: value } }
    assert.equal((await api.fetchImpactMetrics()).completedExchanges, null)
  }
})

test('the dashboard rescue ticker shows no carbon figure and the FAQ does not promise one', () => {
  assert.doesNotMatch(readSource('src/features/gamification/ui/components/RescueTicker.tsx'), /kg CO2e/)
  assert.doesNotMatch(readSource('src/features/support/ui/SupportFaqPage.tsx'), /CO2 saved are displayed in your dashboard/)
})

test('donor listing rows, browse preview, leaderboard, and found-item surfaces render no leftover CO2e or bare Unavailable labels', async () => {
  const uiFiles = [
    'src/features/gamification/ui/CommunityBoardPage.tsx',
    'src/features/gamification/ui/components/CommunityBoardPostcodeList.tsx',
    'src/features/found-items/ui/components/FoundItemImpactMeta.tsx',
    'src/features/found-items/ui/components/FoundItemCard.tsx',
    'src/features/found-items/ui/components/NearbyCard.tsx',
    'src/features/found-items/ui/components/FoundItemDetailsPanel.tsx',
    'src/features/found-items/ui/FoundItemsMapPage.tsx',
    'src/features/browse/ui/PublicBrowsePage.tsx',
  ]
  for (const file of uiFiles) {
    const source = readSource(file)
    assert.doesNotMatch(source, /CO2e|CO₂e/i, file)
    assert.doesNotMatch(source, /['"]Unavailable['"]/, file)
  }

  let response
  const listingsApi = createLoader({ '@/shared/lib/analytics/posthogAnalytics': { beginInvestorAction: () => () => {} }, '@/shared/lib/api/client': { apiRequest: async () => response } })('src/features/listings/api/listingsApi.ts')
  response = {
    data: {
      items: [
        { id: '1', title: 'Desk', status: 'active', estimated_co2_saved_kg: 0 },
        { id: '2', title: 'Lamp', status: 'complete', estimated_co2_saved_kg: 4.5, claim: { id: 'c1', status: 'complete' } },
      ],
    },
  }
  const listed = await listingsApi.fetchDonorListings()
  assert.equal(listed.items[0].meta, 'Waiting for collectors')
  assert.equal(listed.items[1].meta, 'Collection completed')
})
