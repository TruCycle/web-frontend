import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { root } from './ts-module-loader.mjs'

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name)
    return entry.isDirectory() ? sourceFiles(full) : /\.(tsx?|css)$/.test(entry.name) ? [full] : []
  })
}

// A root-relative file the app requests must exist under public/, or the browser logs a 404.
test('every root-relative static file referenced by the app is shipped in public/', () => {
  const missing = []
  for (const file of [...sourceFiles(path.join(root, 'src')), path.join(root, 'index.html')]) {
    const source = fs.readFileSync(file, 'utf8')
    for (const match of source.matchAll(/["'`(]\/((?:[\w-]+\/)*[\w.-]+\.(?:png|jpe?g|svg|webp|ico|gif|mp3|wav|ogg|json|webmanifest|txt|xml|otf|woff2?))["'`)]/gi)) {
      if (!fs.existsSync(path.join(root, 'public', match[1]))) missing.push(path.relative(root, file) + ' -> /' + match[1])
    }
  }
  assert.deepEqual(missing, [])
})
