import { useState } from 'react'
import type { HuntPlace } from '../types'
import PlaceCard, { formatKm, formatRating } from '../components/PlaceCard'

export function directionsUrl(p: HuntPlace & { area?: string }): string {
  if (p.lat !== null && p.lng !== null) {
    const dest = encodeURIComponent(`${p.lat},${p.lng}`)
    const pid = p.google_place_id ? `&destination_place_id=${encodeURIComponent(p.google_place_id)}` : ''
    return `https://www.google.com/maps/dir/?api=1&destination=${dest}${pid}`
  }
  // Koordinat yoksa yalnız isim başka şehre gidebilir: semt + İstanbul ekle (adreste yoksa).
  const parts = [p.name, p.address]
  const has = (w: string) => p.address.toLocaleLowerCase('tr').includes(w.toLocaleLowerCase('tr'))
  if (p.area && !has(p.area)) parts.push(p.area)
  if (!has('İstanbul')) parts.push('İstanbul')
  const q = encodeURIComponent(parts.filter(Boolean).join(' '))
  return `https://www.google.com/maps/search/?api=1&query=${q}`
}

export function telUrl(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '')
  return cleaned.replace('+', '').length >= 3 ? `tel:${cleaned}` : ''
}

const ORDER_APPS = [
  { name: 'Yemeksepeti', url: 'https://www.yemeksepeti.com/' },
  { name: 'Getir', url: 'https://getir.com/yemek/' },
  { name: 'Trendyol', url: 'https://www.trendyol.com/' },
]

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

type Props = { place: HuntPlace; onAgain: () => void }

export default function Winner({ place, onAgain }: Props) {
  const [copied, setCopied] = useState(false)
  const km = formatKm(place.distance_km)
  const rating = formatRating(place.rating, place.rating_count)
  const tel = telUrl(place.phone)

  const copy = () => { void copyText(place.name).then(ok => setCopied(ok)) }
  const order = (url: string) => {
    copy()
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="hunt-screen hunt-winner">
      <PlaceCard place={place} className="hunt-winner-card" eager wordSize={72}>
        <div className="hunt-winner-top"><span className="pill hunt-chip is-on">Kazanan</span></div>
        <div className="hunt-vs-info">
          <div className="nm" style={{ fontSize: 40 }}>
            {place.name}{km ? <> <span>{km.replace(' ', '')}</span></> : null}
          </div>
          <div className="hunt-chip-row" style={{ marginTop: 8 }}>
            {place.cuisine ? <span className="gl pill">{place.cuisine}</span> : null}
            {rating ? <span className="gl pill">{rating}</span> : null}
          </div>
        </div>
      </PlaceCard>

      {place.address ? <p className="hunt-muted" style={{ margin: '0 4px' }}>{place.address}</p> : null}

      <a className="hunt-btn hunt-btn-accent" href={directionsUrl(place)} target="_blank" rel="noopener noreferrer">Yol tarifi</a>
      <div className="hunt-actions">
        {tel ? <a className="hunt-btn gl" href={tel}>Ara</a> : null}
        <button type="button" className="hunt-btn gl" onClick={copy} aria-live="polite">
          {copied ? 'Kopyalandı' : 'İsmi kopyala'}
        </button>
      </div>

      <div>
        <p className="hunt-muted-sm" style={{ margin: '0 4px 8px' }}>Sipariş için: ismi kopyalar, uygulamayı açar.</p>
        <div className="hunt-actions">
          {ORDER_APPS.map(a => (
            <button key={a.name} type="button" className="hunt-btn hunt-btn-sm gl" onClick={() => order(a.url)}>{a.name}</button>
          ))}
        </div>
      </div>

      <button type="button" className="hunt-link" onClick={onAgain}>Yeniden oyna</button>
    </div>
  )
}
