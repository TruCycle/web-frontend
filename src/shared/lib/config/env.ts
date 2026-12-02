const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || '/api'
const websocketUrl = import.meta.env.VITE_WS_URL?.trim() || ''
const defaultSearchPostcode =
  import.meta.env.VITE_DEFAULT_SEARCH_POSTCODE?.trim() || 'IG11 7FR'
const cloudinaryCloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim() || ''
const cloudinaryUploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim() || ''
const cloudinaryFolder = import.meta.env.VITE_CLOUDINARY_FOLDER?.trim() || ''
const googleAnalyticsMeasurementId = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim() || ''
const metaPixelId = import.meta.env.VITE_META_PIXEL_ID?.trim() || ''

const parseFlag = (value: string | undefined, fallback: boolean): boolean => {
  if (value == null) return fallback
  const normalised = value.trim().toLowerCase()
  if (['0', 'false', 'no', 'off', ''].includes(normalised)) return false
  return true
}

const enableSmartSpot = parseFlag(import.meta.env.VITE_ENABLE_SMART_SPOT, false)
const enableMetaPixelSdk = import.meta.env.VITE_ENABLE_META_PIXEL_SDK === 'true'
const enablePhotoCutout = parseFlag(import.meta.env.VITE_ENABLE_PHOTO_CUTOUT, false)
// D1 handoff v2 (QR/code handoff). Off by default; needs backend HANDOFF_V2_ENABLED.
const enableHandoffV2 = parseFlag(import.meta.env.VITE_HANDOFF_V2, false)
const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || ''

export const env = {
  apiBaseUrl,
  websocketUrl,
  defaultSearchPostcode,
  cloudinaryCloudName,
  cloudinaryUploadPreset,
  cloudinaryFolder,
  googleAnalyticsMeasurementId,
  metaPixelId,
  enableMetaPixelSdk,
  enableSmartSpot,
  enablePhotoCutout,
  googleClientId,
  enableHandoffV2,
} as const
