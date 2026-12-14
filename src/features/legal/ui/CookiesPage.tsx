import { LegalPageLayout } from '@/features/legal/ui/LegalPageLayout'
import { usePageMeta } from '@/shared/hooks/usePageMeta'
import { useTrackingConsent } from '@/shared/hooks/useTrackingConsent'
import { Button } from '@/shared/ui/button/Button'

const cookieSections = [
  {
    title: '1. What Cookies And Browser Storage We Use',
    body: 'TruCycle uses strictly necessary browser storage and, only if you choose to opt in, optional analytics and campaign measurement cookies under the UK Privacy and Electronic Communications Regulations (PECR) and UK GDPR. Our consent banner gives equal prominence to accepting or rejecting optional tracking.',
  },
  {
    title: '2. Strictly Necessary Cookies And Storage (Always Active)',
    body: 'Essential cookies and local browser storage keep you signed in securely, protect forms and sessions against tampering, support verification and handoff flows, and remember whether you have accepted or rejected optional cookies. Because the service cannot operate safely without them, strictly necessary storage does not require optional analytics consent.',
  },
  {
    title: '3. Optional Analytics — PostHog (EU Hosted)',
    body: 'Only after you click "Accept" or "Allow optional tracking", PostHog in the European Union (EU) uses cookies and similar browser storage to measure site usage and help us improve TruCycle. It stays off until you allow optional tracking. You can withdraw consent at any time using Reject optional tracking below. This stops optional tracking, discards PostHog events still waiting to be sent, and removes PostHog\'s identifiers from your browser. Your browser keeps only a record of your choice and PostHog\'s opt-out setting, so that choice is respected.',
  },
  {
    title: '4. Optional Measurement — Google Analytics 4 And Meta Pixel',
    body: 'Where enabled on TruCycle, your single consent decision also controls Google Analytics 4 and Meta Pixel. Neither script loads or writes measurement identifiers while optional tracking is rejected or undecided. If enabled later, rejecting optional tracking stops further client-side events from being sent.',
  },
  {
    title: '5. Functional Third-Party Services When Invoked',
    body: 'When you actively choose "Sign in with Google", Google sets session tokens necessary to complete authentication in line with Google’s privacy notice. When you view partner shop locations on the map, map tiles are requested from OpenStreetMap without advertising cookies.',
  },
  {
    title: '6. Managing Or Withdrawing Consent',
    body: 'You can change or withdraw your tracking consent at any time using the buttons below, and you can also block or clear cookies in your browser settings. Declining optional tracking never blocks core TruCycle features such as browsing, listing, claiming, or completing QR handoffs. If you have questions about cookies on TruCycle, email hello@trucycle.co.uk.',
  },
] as const

export default function CookiesPage() {
  const { status, accept, reject } = useTrackingConsent()
  usePageMeta({
    title: 'Cookie Policy — TruCycle',
    description:
      'How TruCycle uses strictly necessary storage and consent-gated optional analytics under UK PECR and UK GDPR.',
    canonicalPath: '/cookies',
  })

  return (
    <LegalPageLayout
      eyebrow="Cookies"
      title="Cookie Policy"
      intro="This Cookie Policy explains what cookies and browser storage TruCycle uses, which technologies are essential, and how you can allow or reject optional tracking at any time."
      lastUpdated="10 December 2026"
      sections={cookieSections}
    >
      <section className="rounded-tc-lg border border-tc-brand-line bg-white p-5 sm:p-6" aria-labelledby="cookie-preferences">
        <h2 id="cookie-preferences" className="text-lg font-semibold leading-6 text-tc-brand-ink">Cookie preferences</h2>
        <p className="my-3 text-sm leading-6 text-tc-brand-body" role="status">
          Optional tracking is {status === 'accepted' ? 'allowed' : 'off'}. You can change your choice here.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="primary" onClick={accept}>Allow optional tracking</Button>
          <Button type="button" variant="secondary" onClick={reject}>Reject optional tracking</Button>
        </div>
      </section>
    </LegalPageLayout>
  )
}
