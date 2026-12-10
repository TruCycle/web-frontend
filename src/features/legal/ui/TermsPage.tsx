import { LegalPageLayout } from '@/features/legal/ui/LegalPageLayout'
import { usePageMeta } from '@/shared/hooks/usePageMeta'

const termsSections = [
  {
    title: '1. About TruCycle And Our Role',
    body: 'TruCycle is operated by TruCycle Ltd (company number 16478005, Royal Docks Centre for Sustainability, 4–6 University Way, London, E16 2RD). TruCycle provides an online coordination platform that connects people offering reusable items with local recipients and partner shops. TruCycle is an intermediary platform only: we do not inspect, own, buy, sell, transport, store, or take custody of community listings, and we do not act as a licensed waste carrier or waste broker.',
  },
  {
    title: '2. Eligibility And Your Account',
    body: 'You must be at least 16 years old to register a personal account (and at least 18 years old to register or operate a partner shop). You agree to provide accurate registration details, verify your email address, keep your login credentials confidential, and notify us promptly at hello@trucycle.co.uk if you suspect unauthorised access.',
  },
  {
    title: '3. Listings, Street Spots And Exchanges',
    body: 'Items on TruCycle are offered strictly for reuse and community benefit, not commercial resale abuse. Only list an item you own or have clear permission from the owner to pass on, and describe its condition, dimensions, and any known faults honestly. If you post or view a street-spotted item, do not assume ownership, do not enter private land without permission, and never assume an item left on public land may be taken without verifying permission. Recipients are responsible for inspecting every item for safety—especially furniture stability, fire safety labels, and electrical condition—before taking or using it.',
  },
  {
    title: '4. Prohibited Items And Acceptable Use',
    body: 'You must not list illegal, stolen, counterfeit, recalled, or hazardous items (including asbestos, clinical or toxic waste, pressurised canisters, loose batteries, fireworks, weapons, or unsafe electrical appliances), nor post spam, misleading carbon claims, harassment, or personal contact data in public descriptions. You must not scrape the platform, bypass rate limits or QR custody checks, or interfere with TruCycle infrastructure.',
  },
  {
    title: '5. Community Points, Impact Counters And Partner Shops',
    body: 'Points, badges, streaks, and impact metrics encourage real-world reuse; they have no monetary value, cannot be redeemed for cash or transferred, and may be revoked or adjusted if an exchange is cancelled or fraudulent. Carbon estimates on street-spotted items are guide figures based on standard category averages rather than audited organisational disclosures. Local partner shops set their own opening hours, storage capacity, and acceptance criteria.',
  },
  {
    title: '6. User Content And Intellectual Property',
    body: 'You retain ownership of the photos, titles, and descriptions you submit, and confirm that they do not infringe anyone else’s privacy or intellectual property rights. You grant TruCycle Ltd a non-exclusive, royalty-free licence to host, display, resize, and distribute that content solely to operate, moderate, and promote the reuse service. All TruCycle branding, code, and design rights remain the property of TruCycle Ltd.',
  },
  {
    title: '7. Disclaimers And Limitation Of Liability',
    body: 'TruCycle is provided on an "as is" and "as available" basis without warranty regarding item condition, legality, availability, or continuous uptime. Nothing in these Terms excludes or limits TruCycle Ltd’s liability for death or personal injury caused by negligence, fraud or fraudulent misrepresentation, or any other liability that cannot lawfully be excluded or limited under the Consumer Rights Act 2015 or the Unfair Contract Terms Act 1977. Subject to that carve-out, TruCycle Ltd is not liable for indirect or consequential losses or for disputes between users, and our total aggregate liability arising out of or in connection with your use of this free platform is limited to £100.',
  },
  {
    title: '8. Suspension, Termination And Account Deletion',
    body: 'We may remove listings or suspend or close accounts where reasonably necessary to protect user safety, prevent abuse or fraud, comply with legal obligations, or maintain platform security. You may stop using TruCycle at any time and request account deletion in line with our Privacy Policy by contacting hello@trucycle.co.uk.',
  },
  {
    title: '9. Changes And Governing Law',
    body: 'We may update these Terms from time to time and will update the Last updated date above when changes take effect. These Terms and any non-contractual obligations arising from them are governed by the laws of England and Wales, and the courts of England and Wales have exclusive jurisdiction, subject to any mandatory consumer protection rights applicable where you live in the UK.',
  },
] as const

export default function TermsPage() {
  usePageMeta({
    title: 'Terms of use — TruCycle',
    description:
      'Rules, safety responsibilities, liability limits, and England & Wales governing law for using TruCycle.',
    canonicalPath: '/terms',
  })

  return (
    <LegalPageLayout
      eyebrow="Terms"
      title="Terms of use"
      intro="These Terms of use govern your access to TruCycle, community item listings, street-spotted posts, messaging, partner shop drop-offs, and exchanges."
      lastUpdated="10 December 2026"
      sections={termsSections}
    />
  )
}
