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
  })
}
