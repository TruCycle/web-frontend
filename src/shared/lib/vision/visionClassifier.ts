import { beginInvestorAction } from '@/shared/lib/analytics/posthogAnalytics'
// Cloudflare Worker-backed image recognition for the Spot flow.
//
// Replaces the in-browser MobileNet/TensorFlow classifier: the image is
// compressed client-side and POSTed to the TruCycle Vision Worker
// (@cf/meta/llama-3.2-11b-vision-instruct), which returns a structured item
// analysis. We map that onto a CatalogHint the Post flow already understands.

import { env } from '@/shared/lib/config/env'
import { apiRequest } from '@/shared/lib/api/client'
import { unwrapApiData } from '@/shared/lib/api/envelope'

export interface CatalogHint {
  readonly category: (typeof CATEGORY_MAP)[keyof typeof CATEGORY_MAP]
  readonly keyword: string
  readonly displayLabel: string
}

const MAX_DIMENSION = 1000
const JPEG_QUALITY = 0.85

interface WorkerItemData {
  readonly item_type?: unknown
  readonly suggested_category?: unknown
  readonly condition?: unknown
  readonly reusable?: unknown
  readonly notes?: unknown
}

interface WorkerResponse {
  readonly success?: boolean
  readonly data?: WorkerItemData | null
  readonly raw?: string
  readonly error?: string
}

// The worker's suggested_category enum -> our FoundItemCategory.
const CATEGORY_MAP = {
  furniture: 'furniture',
  kitchenware: 'appliances',
  'books + media': 'books',
  'kids + baby': 'toys',
  'garden + tools': 'outdoor',
  'tech shelf': 'electronics',
  clothing: 'clothing',
  other: 'other',
} as const

function isVisionConfigured(): boolean {
  return env.enableSmartSpot
}

function toTitleCase(value: string): string {
  return value.replace(/\b\w/g, (char) => char.toUpperCase())
}

async function compressImage(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the image.'))
    reader.onload = (event) => {
      const image = new Image()
      image.onerror = () => reject(new Error('Could not decode the image.'))
      image.onload = () => {
        let width = image.width
        let height = image.height
        if (width > height && width > MAX_DIMENSION) {
          height = Math.round((height * MAX_DIMENSION) / width)
          width = MAX_DIMENSION
        } else if (height >= width && height > MAX_DIMENSION) {
          width = Math.round((width * MAX_DIMENSION) / height)
          height = MAX_DIMENSION
        }

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        if (!context) {
          reject(new Error('Canvas is not available.'))
          return
        }
        context.drawImage(image, 0, 0, width, height)
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('Image compression failed.'))),
          'image/jpeg',
          JPEG_QUALITY,
        )
      }
      image.src = event.target?.result as string
    }
    reader.readAsDataURL(file)
  })
}

/**
 * Classify a captured/selected image via the Cloudflare Vision Worker.
 * Returns a CatalogHint for smart pre-fill, or null when the worker is not
 * configured / could not produce a confident structured result.
 */
export async function classifyImageWithWorker(file: File, context: 'spot' | 'listing' = 'spot'): Promise<CatalogHint | null> {
  if (!isVisionConfigured()) return null
  const capture = beginInvestorAction()
  const started = Date.now()
  try {
    const hint = await classifyConfiguredImage(file, context)
    if (context === 'spot') capture('spot_photo_analysed', {
      outcome: hint ? 'success' : 'error', ai_category: hint?.category ?? null, duration_ms: Date.now() - started,
    })
    return hint
  } catch (error) {
    if (context === 'spot') capture('spot_photo_analysed', { outcome: 'error', ai_category: null, duration_ms: Date.now() - started })
    throw error
  }
}

async function classifyConfiguredImage(file: File, context: 'spot' | 'listing'): Promise<CatalogHint | null> {
  const compressed = await compressImage(file)
  const formData = new FormData()
  formData.append('image', compressed, 'spot.jpg')
  // The API chooses the prompt for each context; only admins may send a custom prompt.
  formData.append('context', context)
  const response = await apiRequest<WorkerResponse, FormData>('/found-items/vision', {
    method: 'POST',
    body: formData,
    timeoutMs: 25_000,
  })
  const payload = unwrapApiData<WorkerResponse>(response)
  const data = payload.data
  if (!payload.success || !data) {
    return null
  }

  const itemType = typeof data.item_type === 'string' ? data.item_type.trim() : ''
  const suggested =
    typeof data.suggested_category === 'string'
      ? data.suggested_category.trim().toLowerCase()
      : ''
  const category = Object.hasOwn(CATEGORY_MAP, suggested) ? CATEGORY_MAP[suggested as keyof typeof CATEGORY_MAP] : 'other'

  if (!itemType && category === 'other') {
    return null
  }

  return {
    category,
    keyword: itemType,
    displayLabel: itemType ? toTitleCase(itemType) : toTitleCase(suggested || 'item'),
  }
}

export function isVisionWorkerEnabled(): boolean {
  return isVisionConfigured()
}
