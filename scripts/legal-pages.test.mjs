import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (file) => readFileSync(path.join(root, file), 'utf8')
const countWords = (text) => text.trim().split(/\s+/).filter(Boolean).length

test('LegalPageLayout renders Last updated metadata when provided', () => {
  const source = read('src/features/legal/ui/LegalPageLayout.tsx')
  assert.match(source, /readonly lastUpdated\?: string/)
  assert.match(source, /Last updated: \{lastUpdated\}/)
})

test('PrivacyPage includes substantive UK GDPR Art. 6 bases, retention, ICO rights and Last updated', () => {
  const source = read('src/features/legal/ui/PrivacyPage.tsx')
  assert.match(source, /lastUpdated="10 December 2026"/)
  assert.match(source, /hello@trucycle\.co\.uk/)
  assert.match(source, /Art\. 6\(1\)\(b\)/)
  assert.match(source, /https:\/\/ico\.org\.uk/)
  assert.match(source, /6 years/)
  assert.ok(countWords(source) >= 500, 'PrivacyPage must hold substantive UK GDPR copy')
})

test('TermsPage includes platform role, liability carve-out, England & Wales governing law and Last updated', () => {
  const source = read('src/features/legal/ui/TermsPage.tsx')
  assert.match(source, /lastUpdated="10 December 2026"/)
  assert.match(source, /waste broker/i)
  assert.match(source, /death or personal injury caused by negligence/i)
  assert.match(source, /England and Wales/)
  assert.ok(countWords(source) >= 500, 'TermsPage must hold substantive UK Terms copy')
})

test('CookiesPage documents strictly necessary vs optional tracking and Last updated', () => {
  const source = read('src/features/legal/ui/CookiesPage.tsx')
  assert.match(source, /lastUpdated="10 December 2026"/)
  assert.match(source, /Strictly Necessary/i)
  assert.match(source, /PostHog/i)
  assert.match(source, /removes PostHog\\'s identifiers/)
  assert.match(source, /record of your choice and PostHog\\'s opt-out setting/)
  assert.match(source, /PECR/i)
  assert.ok(countWords(source) >= 350, 'CookiesPage must hold substantive PECR/UK GDPR cookie copy')
})
