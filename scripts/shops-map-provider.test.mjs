import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8')

test('PartnerShopsPage uses OpenStreetMap Leaflet map instead of a Google Maps iframe embed', () => {
  const page = read('src/features/partner-shops/ui/PartnerShopsPage.tsx')
  assert.doesNotMatch(page, /<iframe/i)
  assert.doesNotMatch(page, /output=embed/i)
  assert.doesNotMatch(page, /google\.com\/maps/i)
  assert.match(page, /ShopLocationMap/)
})

test('ShopLocationMap renders OpenStreetMap tiles with contributor attribution', () => {
  const component = read('src/features/partner-shops/ui/components/ShopLocationMap.tsx')
  assert.match(component, /from 'react-leaflet'/)
  assert.match(component, /https:\/\/\{s\}\.tile\.openstreetmap\.org\/\{z\}\/\{x\}\/\{y\}\.png/)
  assert.match(component, /https:\/\/www\.openstreetmap\.org\/copyright/)
})
