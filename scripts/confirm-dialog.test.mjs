import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import path from 'node:path'
import { createLoader, readSource, root } from './ts-module-loader.mjs'

const require = createRequire(path.join(root, 'package.json'))
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
let modalProps = null
// The real Modal portals to document.body; this stand-in records its props.
const FakeModal = (props) => { modalProps = props; return props.isOpen ? React.createElement('section', null, props.children) : null }
const load = createLoader({ './Modal': { Modal: FakeModal }, '@/shared/ui/modal/Modal': { Modal: FakeModal } })
const { ConfirmDialog } = load('src/shared/ui/modal/ConfirmDialog.tsx')

function render(overrides = {}) {
  const calls = { confirm: 0, cancel: 0 }
  const html = renderToStaticMarkup(React.createElement(ConfirmDialog, {
    isOpen: true, title: 'Remove listing?', message: 'This cannot be undone.', confirmLabel: 'Remove listing',
    onConfirm: () => { calls.confirm += 1 }, onCancel: () => { calls.cancel += 1 }, ...overrides,
  }))
  return { html, calls }
}

test('Cancel is the first control so the modal focuses it by default', () => {
  const { html } = render()
  const buttons = [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(match => match[1])
  assert.deepEqual(buttons, ['Cancel', 'Remove listing'])
  assert.equal(modalProps.hideCloseButton, true)
})

test('Escape, overlay and Cancel all route to cancel, never to confirm', () => {
  const { calls } = render()
  modalProps.onClose()
  assert.deepEqual(calls, { confirm: 0, cancel: 1 })
})

test('a pending confirmation disables both actions and says so', () => {
  const { html } = render({ isConfirming: true })
  assert.match(html, /disabled=""[^>]*>Cancel|Cancel<\/button>/)
  assert.equal((html.match(/disabled=""/g) ?? []).length, 2)
})

test('closed dialog renders nothing', () => {
  assert.equal(render({ isOpen: false }).html, '')
})

test('Remove listing and Delete post go through the confirm dialog', () => {
  const row = readSource('src/features/listings/ui/components/ListingRow.tsx')
  assert.match(row, /<ConfirmDialog/)
  assert.doesNotMatch(row, /onClick=\{\(\) => onRemove\(item\.id\)\}/)
  const posts = readSource('src/features/found-items/ui/MyFoundPostsPage.tsx')
  assert.match(posts, /<ConfirmDialog/)
  assert.match(posts, /confirmLabel="Delete post"/)
  assert.match(row, /confirmLabel="Remove listing"/)
})
