import { LegalPageLayout } from '@/features/legal/ui/LegalPageLayout'
import { usePageMeta } from '@/shared/hooks/usePageMeta'

const privacySections = [
  {
    title: 'What We Collect',
    body: 'We collect the details needed to run TruCycle, such as your name, email address, location details for item exchange, and the activity you create inside the app.',
  },
  {
    title: 'How We Use It',
    body: 'We use your information to power listings, support exchanges, secure accounts, improve product performance, and keep core app features working reliably.',
  },
  {
    title: 'Optional Analytics',
    body: 'With your consent, we use PostHog in the European Union (EU) to measure site usage and improve TruCycle. Optional analytics stays off until you accept it. You can withdraw consent at any time in Cookie preferences on our Cookie Policy page. Withdrawing consent turns off future optional tracking without preventing you from using TruCycle. The same choice also controls Google Analytics 4 and, where enabled, Meta Pixel.',
  },
  {
    title: 'Sharing Item Photos And Descriptions',
    body: 'Show the item rather than the people or home around it. Keep personal documents, house numbers, vehicle number plates and unnecessary views of home interiors out of photos. Avoid putting private contact or exact address details into public descriptions.',
  },
  {
    title: 'How We Protect It',
    body: 'We limit access to your data, use standard security controls, and only keep information for as long as it is needed to provide the service or meet legal obligations.',
  },
] as const

export default function PrivacyPage() {
  usePageMeta({
    title: 'Privacy Policy — TruCycle',
    description:
      'Learn how TruCycle handles your information, what we collect, and how we protect your data.',
    canonicalPath: '/privacy',
  })

  return (
    <LegalPageLayout
      eyebrow="Privacy"
      title="Privacy Policy"
      intro="This page explains the basics of how TruCycle handles your information while you use the platform."
      sections={privacySections}
    />
  )
}
