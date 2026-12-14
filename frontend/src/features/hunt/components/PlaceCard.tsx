import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { HuntPlace } from '../types'
import { categoryVisual } from '../categoryVisual'
import Attribution from './Attribution'
import { isProxyPhoto, loadPhoto } from '../photoCache'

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

/**
 * Proxy fotoğrafları oturum önbelleğinden (object URL) gelir — aynı foto bir kez çekilir.
 * Diğer görseller doğrudan <img src>. Hata/429'da null → kategori görseli.
 */
function usePhoto(src: string): [string | null, () => void] {
  const proxied = Boolean(src) && isProxyPhoto(src)
  const [state, setState] = useState<{ src: string; url: string | null; failed: boolean }>({ src: '', url: null, failed: false })
  useEffect(() => {
    if (!proxied) return
    let alive = true
    loadPhoto(src).then(
      url => { if (alive) setState({ src, url, failed: false }) },
      () => { if (alive) setState({ src, url: null, failed: true }) },
    )
    return () => { alive = false }
  }, [src, proxied])
  const fail = () => setState({ src, url: null, failed: true })
  if (!src || (state.src === src && state.failed)) return [null, fail]
  if (!proxied) return [src, fail]
  return [state.src === src ? state.url : null, fail]
}

export default function PlaceCard({ place, className = '', style, eager, wordSize = 64, children }: Props) {
  const [photo, onPhotoError] = usePhoto(safeImageUrl(place.image_url))
  const showPhoto = photo !== null
  const visual = categoryVisual(place.cuisine)

  return (
    <div className={`hunt-card ${className}`} style={{ background: visual.tone, ...style }}>
      {showPhoto ? (
        <img
          className="hunt-card-img"
          src={photo}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={onPhotoError}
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
