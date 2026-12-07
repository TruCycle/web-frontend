import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createLoader } from './ts-module-loader.mjs'

function render(showcase) {
  const load = createLoader({
    'react-router-dom': { useLocation: () => ({ pathname: '/login' }), Link: ({ to, children, ...props }) => React.createElement('a', { ...props, href: to }, children) },
    '@/shared/hooks/usePageMeta': { usePageMeta() {} },
    '@/assets/logo.svg': { __esModule: true, default: 'logo.svg' },
    '@/assets/icons/check.svg': { __esModule: true, default: 'check.svg' },
    '@/assets/icons/star.svg': { __esModule: true, default: 'star.svg' },
  })
  const { AuthPageFrame } = load('src/features/auth/ui/components/AuthPageFrame.tsx')
  return renderToStaticMarkup(React.createElement(AuthPageFrame, {
    formTitle: 'Synthetic form', formDescription: 'Existing account action', showcase,
    footer: React.createElement('a', { href: '/login' }, 'Return to login'),
  }, React.createElement('form', null, React.createElement('label', null, 'Email', React.createElement('input', { name: 'email', type: 'email' })), React.createElement('button', { type: 'submit' }, 'Continue'))))
}

for (const [name, showcase] of [
  ['default', undefined],
  ['verification guidance', { titlePrefix: 'Secure your', titleAccent: 'TruCycle account.', benefits: ['Verified email ownership'], quote: 'Support guidance is not a review', authorName: 'TruCycle Team' }],
  ['partner guidance', { titlePrefix: 'Partner shops', titleAccent: 'Manage handoffs', benefits: ['Review shop activity'], quote: 'Partner guidance is not a review', avatarSrc: '/profile-picture.jpg' }],
]) test(`${name} keeps the form and guidance without testimonial treatment`, () => {
  const html = render(showcase)
  assert.doesNotMatch(html, /Sophie|Jan 2026|star\.svg|profile-picture\.jpg|<article\b|Support guidance is not a review|Partner guidance is not a review/)
  assert.match(html, /Synthetic form/)
  assert.match(html, /name="email"/)
  assert.match(html, /type="submit"/)
  assert.match(html, /Return to login/)
  assert.match(html, /logo\.svg/)
  if (showcase) for (const benefit of showcase.benefits) assert.ok(html.includes(benefit))
})
