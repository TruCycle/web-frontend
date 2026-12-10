import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (file) => readFileSync(path.join(root, file), 'utf8')

test('PostFoundItemPage keeps mobile camera flow alive in phone landscape orientation', () => {
  const source = read('src/features/found-items/ui/PostFoundItemPage.tsx')
  assert.match(source, /MOBILE_CAPTURE_MEDIA_QUERY\s*=\s*'\(max-width: 767px\), \(max-height: 500px\)'/)
  assert.match(source, /useMediaQuery\(MOBILE_CAPTURE_MEDIA_QUERY\)/)
  assert.match(source, /const \[hasEnteredMobileFlow, setHasEnteredMobileFlow\] = useState\(isMobileViewport\)/)
  assert.match(source, /const isMobileFlowActive = isMobileViewport \|\| hasEnteredMobileFlow/)
  assert.match(source, /if \(!isMobileFlowActive\) \{\s*return <DesktopOnlyNotice \/>\s*\}/)
  assert.match(source, /<p role="alert" className="rounded-tc-md border border-tc-brand-dangerLine/)
})

test('ListItemDialog renders photo upload errors inline beside Photos controls', () => {
  const source = read('src/shared/ui/modal/ListItemDialog.tsx')
  assert.match(source, /const \[photoUploadError, setPhotoUploadError\] = useState<string \| null>\(null\)/)
  assert.match(source, /if \(!hasCloudinaryConfig\(\)\) \{\s*const unavailableMessage = 'Photo upload is temporarily unavailable\. Please try again later\.';\s*setPhotoUploadError\(unavailableMessage\);/)
  assert.match(source, /setPhotoUploadError\(uploadFailureMessage\);/)
  assert.match(source, /\{photoUploadError \? \(\s*<p role="alert"[^>]*>[\s\S]*?\{photoUploadError\}[\s\S]*?<\/p>\s*\) : null\}/)
})

test('PostFoundItemForm catches photo upload errors and displays them inline', () => {
  const source = read('src/features/found-items/ui/components/PostFoundItemForm.tsx')
  assert.match(source, /const \[uploadError, setUploadError\] = useState<string \| null>\(null\)/)
  assert.match(source, /\} catch \(caughtError\) \{\s*setIsCameraOpen\(false\)\s*setUploadError\(/)
  assert.match(source, /\{uploadError \? \(\s*<p role="alert"[^>]*>[\s\S]*?\{uploadError\}[\s\S]*?<\/p>\s*\) : null\}/)
})
