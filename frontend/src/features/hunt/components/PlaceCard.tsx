import { useState, type CSSProperties, type ReactNode } from 'react'
import type { HuntPlace } from '../types'
import { categoryVisual } from '../categoryVisual'
import Attribution from './Attribution'

/** "1,2 km", "900 m", "13 km"; mesafe yoksa (seed) boş. */
export function formatKm(km: number | null): string {
  if (km === null || !Number.isFinite(km) || km < 0) return ''
  if (km < 1) return `${Math.round(km * 100) * 10} m`
  if (km >= 10) return `${Math.round(km)} km`
  return `${km.toFixed(1).replace('.', ',')} km`
}

/** "★ 4,6 (812)" — puan yoksa boş. */
export function formatRating(rating: number, count: number): string {
  if (!(rating > 0)) return ''
  const r = rating.toFixed(1).replace('.', ',')
  return count > 0 ? `★ ${r} (${count.toLocaleString('tr-TR')})` : `★ ${r}`
}

/** Yalnızca aynı köken (/api/...) ya da https görseller. */
export function safeImageUrl(url: string): string {
  if (!url) return ''
  if (url.startsWith('/') && !url.startsWith('//')) return url
  if (/^https:\/\//i.test(url)) return url
  return ''
}

type Props = {
  place: HuntPlace
  className?: string
  style?: CSSProperties
  eager?: boolean
  wordSize?: number
  children?: ReactNode
}

export default function PlaceCard({ place, className = '', style, eager, wordSize = 64, children }: Props) {
  const src = safeImageUrl(place.image_url)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showPhoto = Boolean(src) && failedSrc !== src
  const visual = categoryVisual(place.cuisine)

  return (
    <div className={`hunt-card ${className}`} style={{ background: visual.tone, ...style }}>
      {showPhoto ? (
        <img
          className="hunt-card-img"
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <div className="hunt-card-visual" style={{ background: visual.background }} aria-hidden="true">
          <span style={{ fontSize: wordSize }}>{visual.word}</span>
        </div>
      )}
      <div className="hunt-card-shade" aria-hidden="true" />
      <Attribution source={place.source} photoBy={showPhoto ? place.photo_attribution : ''} />
      {children}
    </div>
  )
}
