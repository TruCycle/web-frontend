import assert from 'node:assert/strict'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import React from 'react'
import { createLoader } from './ts-module-loader.mjs'

for (const page of ['PrivacyPage', 'CookiesPage']) {
  test(`${page} discloses PostHog EU and optional tracking choices`, () => {
    const load = createLoader({
      '@/shared/hooks/usePageMeta': { usePageMeta() {} },
      '@/shared/hooks/useTrackingConsent': { useTrackingConsent: () => ({status: 'rejected', accept() {}, reject() {}}) },
      '@/features/legal/ui/LegalPageLayout': { LegalPageLayout: ({ sections }) => React.createElement('main', null, sections.map(section => React.createElement('section', {key: section.title}, section.title, section.body))) },
    })
    const Page = load(`src/features/legal/ui/${page}.tsx`).default
    const html = renderToStaticMarkup(React.createElement(Page))
    assert.match(html, /PostHog/)
    assert.match(html, /European Union|\bEU\b/)
    assert.match(html, /consent|permission/)
    assert.match(html, /withdraw|change your choice/)
    // The same consent toggle also starts GA4 and (where enabled) Meta Pixel.
    assert.match(html, /Google Analytics 4/)
    assert.match(html, /Meta Pixel/)
  })
}

test('CookiesPage states exactly what withdrawal leaves in the browser', () => {
  const load = createLoader({
    '@/shared/hooks/usePageMeta': { usePageMeta() {} },
    '@/shared/hooks/useTrackingConsent': { useTrackingConsent: () => ({status: 'rejected', accept() {}, reject() {}}) },
    '@/features/legal/ui/LegalPageLayout': { LegalPageLayout: ({ sections }) => React.createElement('main', null, sections.map(section => React.createElement('section', {key: section.title}, section.body))) },
  })
  const html = renderToStaticMarkup(React.createElement(load('src/features/legal/ui/CookiesPage.tsx').default))
  // Withdrawal keeps the app's consent record and PostHog's opt-out flag (__ph_opt_in_out_<token>).
  assert.doesNotMatch(html, /removes the optional analytics storage/)
  assert.match(html, /removes PostHog&#x27;s identifiers/)
  assert.match(html, /record of your choice and PostHog&#x27;s opt-out setting/)
})
