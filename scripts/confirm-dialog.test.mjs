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

test('the dialog is an alertdialog described by its message', () => {
  const { html } = render()
  assert.equal(modalProps.role, 'alertdialog')
  const id = modalProps.ariaDescribedBy
  assert.ok(id)
  assert.match(html, new RegExp('<p id="' + id.replace(/[^\w-]/g, '\\$&') + '"[^>]*>This cannot be undone.</p>'))
})

test('while the request runs, Escape and the overlay cannot dismiss the dialog', () => {
  const { calls } = render({ isConfirming: true })
  modalProps.onClose()
  assert.deepEqual(calls, { confirm: 0, cancel: 0 })
})

test('when focus was lost with the removed row it moves to the fallback element', () => {
  const { focusFallbackIfLost } = load('src/shared/ui/modal/modalFocus.ts')
  let focused = 0
  const heading = { isConnected: true, focus: () => { focused += 1 } }
  const body = {}
  focusFallbackIfLost({ activeElement: body, body }, heading)
  assert.equal(focused, 1)
  focusFallbackIfLost({ activeElement: null, body }, heading)
  assert.equal(focused, 2)
  focusFallbackIfLost({ activeElement: { isConnected: true }, body }, heading)
  assert.equal(focused, 2)
  assert.doesNotThrow(() => focusFallbackIfLost({ activeElement: body, body }, null))
})

test('callers keep the dialog busy during the request and pass a focus fallback', () => {
  const row = readSource('src/features/listings/ui/components/ListingRow.tsx')
  assert.match(row, /isConfirming=\{removingId === item\.id\}/)
  assert.match(row, /restoreFocusRef=\{/)
  const posts = readSource('src/features/found-items/ui/MyFoundPostsPage.tsx')
  assert.match(posts, /isConfirming=\{isDeleting\}/)
  assert.match(posts, /restoreFocusRef=\{/)
  for (const file of ['src/features/home/ui/Dashboard.tsx', 'src/features/listings/ui/YourListingsPage.tsx']) {
    assert.match(readSource(file), /restoreFocusRef=\{/, file)
  }
})
