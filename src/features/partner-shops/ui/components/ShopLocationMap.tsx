import 'leaflet/dist/leaflet.css'

import { divIcon, point } from 'leaflet'
import { useEffect } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'

interface ShopLocationMapProps {
  readonly shopName: string
  readonly address: string
  readonly postcode: string
  readonly latitude: number
  readonly longitude: number
}

const shopPinIcon = divIcon({
  className: '',
  iconSize: point(34, 44),
  iconAnchor: point(17, 42),
  html: `
    <div style="filter:drop-shadow(0 8px 14px rgba(0,0,0,0.28));">
      <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M17 43C17 43 32 27.4 32 16.5C32 8.49 25.28 2 17 2C8.72 2 2 8.49 2 16.5C2 27.4 17 43 17 43Z" fill="#447D24" stroke="#FFFFFF" stroke-width="3"/>
        <circle cx="17" cy="16.5" r="5" fill="#FFFFFF"/>
      </svg>
    </div>
  `,
})

function RecenterOnShop({ latitude, longitude }: { readonly latitude: number; readonly longitude: number }) {
  const map = useMap()

  useEffect(() => {
    map.setView([latitude, longitude], 14)
  }, [map, latitude, longitude])

  return null
}

export function ShopLocationMap({
  shopName,
  address,
  postcode,
  latitude,
  longitude,
}: ShopLocationMapProps) {
  return (
    <div className="min-h-[320px] h-full w-full md:min-h-[620px]" aria-label={`Map view of ${shopName}`}>
      <MapContainer
        center={[latitude, longitude]}
        zoom={14}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%', minHeight: '320px' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterOnShop latitude={latitude} longitude={longitude} />
        <Marker position={[latitude, longitude]} icon={shopPinIcon}>
          <Popup>
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold text-tc-brand-ink">{shopName}</p>
              <p className="text-tc-brand-body">{address}</p>
              <p className="text-tc-brand-muted">{postcode}</p>
            </div>
          </Popup>
        </Marker>
      </MapContainer>
    </div>
  )
}
