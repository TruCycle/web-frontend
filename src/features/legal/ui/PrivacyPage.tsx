import { LegalPageLayout } from '@/features/legal/ui/LegalPageLayout'
import { usePageMeta } from '@/shared/hooks/usePageMeta'

const privacySections = [
  {
    title: '1. Who We Are (Data Controller)',
    body: 'TruCycle Ltd (company number 16478005, registered office: Royal Docks Centre for Sustainability, 4–6 University Way, London, E16 2RD) is the data controller responsible for personal data processed through TruCycle. For privacy questions or to exercise your UK GDPR rights, email hello@trucycle.co.uk.',
  },
  {
    title: '2. Personal Data We Collect',
    body: 'We collect information you provide when creating or managing an account (first and last name, email address, securely hashed password or Google Sign-In identifier, and email verification status), optional profile and location details (UK postcode and, when arranging an exchange at home, an optional street address), item listings and photos, claims, QR handoff scans, direct messages, user reviews, partner shop records, and essential security and rate-limiting telemetry. Where you opt in to optional analytics, we also record pseudonymous usage events.',
  },
  {
    title: '3. Why We Use Your Data And Lawful Bases (UK GDPR Art. 6)',
    body: 'We process personal data under UK GDPR using four lawful bases. First, performance of a contract (Art. 6(1)(b)) to operate your account, publish item listings, process claims and QR handoffs, deliver messages, and send transactional emails. Second, legitimate interests (Art. 6(1)(f)) to protect accounts, prevent fraud, enforce rate limits, moderate unsafe listings, and keep the service reliable. Third, your consent (Art. 6(1)(a)) for optional PostHog EU analytics, Google Analytics 4, Meta Pixel, and optional browser camera or GPS location permissions, which you can withdraw at any time. Fourth, legal obligations (Art. 6(1)(c)) where records must be preserved or disclosed by law.',
  },
  {
    title: '4. Public Identity, Location And Photo Privacy',
    body: 'We minimise what other users see publicly. Listings, street spots, reviews, and community views display only your first name (or "Community member" once an account is deleted) and an approximate outward postcode or general area. Exact pickup street addresses are withheld until a claim is approved or a collection is arranged. When taking photos, show only the item and exclude people, house numbers, number plates, personal documents, or unnecessary views inside a home.',
  },
  {
    title: '5. Processors And Third-Party Services',
    body: 'We do not sell your personal data. We share data only with vetted processors acting on our instructions: Railway (application hosting), Supabase (PostgreSQL database hosting), Cloudinary (image storage), Brevo and Resend (transactional account and notification emails), Postcodes.io (UK postcode resolution), OpenStreetMap (map tiles and OpenStreetMap Nominatim location lookup for item listings and partner shops), and Cloudflare Workers AI for stateless image classification (uploaded photos are processed transiently in memory and not stored for training). Google Sign-In is used only if you choose to authenticate with Google, and PostHog (EU), Google Analytics 4, and Meta Pixel run only when you opt in to optional tracking.',
  },
  {
    title: '6. International Transfers',
    body: 'Where a processor handles personal data outside the United Kingdom, we ensure safeguards are in place under UK data protection law, relying on UK adequacy regulations, the UK International Data Transfer Agreement (IDTA), or the UK Addendum to Standard Contractual Clauses.',
  },
  {
    title: '7. How Long We Keep Your Data (Retention)',
    body: 'We keep account records while your account remains active. You may request account erasure by emailing hello@trucycle.co.uk (in-app self-service erasure remains disabled pending final legal review). When an erasure request is actioned, active refresh sessions are revoked and your profile details (name, email, phone, postcode, and avatar reference), saved addresses, notifications, and active drafts are erased or pseudonymised; anonymised custody, review, and sustainability records without personal contact fields may be kept for up to 6 years. Automated purge schedules for revoked sessions, chat messages, and disaster-recovery restore suppression are being finalised before self-service erasure is enabled. Redacted application security logs are retained for up to 30 days, and encrypted database snapshots roll off within 30 days.',
  },
  {
    title: '8. Your Rights And How To Complain',
    body: 'Under UK GDPR, you have rights of access, rectification, erasure, restriction of processing, data portability, and the right to object to legitimate-interest processing or withdraw consent at any time. You can submit privacy or erasure requests to hello@trucycle.co.uk; we normally respond within one month. You also have the right to lodge a complaint with the UK supervisory authority, the Information Commissioner’s Office (ICO), at https://ico.org.uk or by calling 0303 123 1113.',
  },
  {
    title: '9. Age Requirement And Policy Updates',
    body: 'TruCycle consumer accounts are intended for users aged 16 or over, and partner shop management accounts are intended for authorised representatives aged 18 or over. If we make material changes to this Privacy Policy, we will update the Last updated date above and notify active users where appropriate.',
  },
] as const

export default function PrivacyPage() {
  usePageMeta({
    title: 'Privacy Policy — TruCycle',
    description:
      'Learn how TruCycle Ltd processes, protects, retains, and respects your personal data under UK GDPR.',
    canonicalPath: '/privacy',
  })

  return (
    <LegalPageLayout
      eyebrow="Privacy"
      title="Privacy Policy"
      intro="This Privacy Policy explains how TruCycle Ltd collects, uses, shares, and protects personal data under UK GDPR and the Data Protection Act 2018."
      lastUpdated="10 December 2026"
      sections={privacySections}
    />
  )
}
