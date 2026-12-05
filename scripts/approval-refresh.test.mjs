import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader, readSource } from './ts-module-loader.mjs'

// F-05: after the donor approves a request, every view of that listing shows it as approved without a reload.
const load = createLoader({ '@/shared/lib/api/client': { apiRequest: async () => ({ data: {} }) } })
const requests = () => load('src/features/listings/ui/listingRequests.ts')

const claim = (id, status) => ({ id, status, message: null, createdAt: null, approvedAt: null, completedAt: null, collector: { id: `${id}-c`, name: 'Jane', profileImageUrl: null } })
const listing = (id, claims) => ({ id, title: 'Lamp', status: 'Active', claimStatus: claims[0]?.status ?? null, claims, allClaimsListed: true })

test('approving a request marks that claim approved and leaves the rest alone', () => {
  const { withClaimApproved, listingRequestSummary } = requests()
  const before = [listing('a', [claim('c1', 'pending_approval'), claim('c2', 'pending_approval')]), listing('b', [claim('c3', 'pending_approval')])]
  const after = withClaimApproved(before, 'c1', '2026-12-04T12:00:00.000Z')
  const a = after.find((entry) => entry.id === 'a')
  assert.equal(a.claims.find((entry) => entry.id === 'c1').status, 'approved')
  assert.equal(a.claims.find((entry) => entry.id === 'c1').approvedAt, '2026-12-04T12:00:00.000Z')
  assert.equal(a.claims.find((entry) => entry.id === 'c2').status, 'pending_approval')
  assert.equal(a.claimStatus, 'approved')
  assert.equal(after.find((entry) => entry.id === 'b'), before[1])
  assert.deepEqual([...listingRequestSummary(a).entries].map((entry) => entry.statusLabel).sort(), ['Approved', 'Pending'])
  assert.equal(before[0].claims[0].status, 'pending_approval', 'the input is not mutated')
})

test('an unknown claim id changes nothing', () => {
  const { withClaimApproved } = requests()
  const before = [listing('a', [claim('c1', 'pending_approval')])]
  assert.equal(withClaimApproved(before, 'nope', null), before)
})

test('the panel reports an approval and both donor views update and refetch', () => {
  const panel = readSource('src/features/listings/ui/components/ListingOffcanvas.tsx')
  assert.match(panel, /readonly onClaimApproved\?: \(claimId: string\) => void/)
  assert.match(panel, /await approveDonorListingClaim\(request\.id\)[\s\S]{0,400}onClaimApproved\?\.\(request\.id\)/)
  const hook = readSource('src/features/listings/hooks/useDonorListings.ts')
  assert.match(hook, /markClaimApproved/)
  assert.match(hook, /withClaimApproved\(/)
  for (const file of ['src/features/listings/ui/YourListingsPage.tsx', 'src/features/home/ui/Dashboard.tsx']) {
    assert.match(readSource(file), /onClaimApproved=\{/, file)
  }
})

test('the panel applies its own approvals to "All requests" too', () => {
  const panel = readSource('src/features/listings/ui/components/ListingOffcanvas.tsx')
  assert.match(panel, /setApprovedHere\(\(current\) => \[\.\.\.current, request\.id\]\)/)
  assert.match(panel, /listingRequestSummary\(\s*approvedHere\.reduce/)
})
