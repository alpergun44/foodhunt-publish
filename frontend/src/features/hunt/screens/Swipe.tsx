import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { HuntRow } from '../../../api'
import type { SwipeDecision, SwipeState } from '../swipe'
import { categoryVisual } from '../categoryVisual'
import PlaceCard, { formatKm, formatRating } from '../components/PlaceCard'
import { directionsUrl } from './Winner'

type Props = {
  state: SwipeState
  onDecide: (d: SwipeDecision) => void
  onBack: () => void
}

const THRESHOLD = 90

export default function Swipe({ state, onDecide, onBack }: Props) {
  const deck = state.deck as HuntRow[]
  const card = deck[state.index]
  const next = deck[state.index + 1]
  const [dx, setDx] = useState(0)
  const start = useRef<number | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') onDecide('skip')
      else if (e.key === 'ArrowRight') onDecide('like')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDecide])

  if (!card) return null

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return
    start.current = e.clientX
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current !== null) setDx(e.clientX - start.current)
  }
  const up = () => {
    if (start.current === null) return
    start.current = null
    if (dx > THRESHOLD) onDecide('like')
    else if (dx < -THRESHOLD) onDecide('skip')
    setDx(0)
  }

  // İlerleme noktaları: önceki 2, şimdiki, sonraki 2.
  const dots = [-2, -1, 0, 1, 2].map(o => deck[state.index + o]).map((p, i) => ({ p, i }))
  const km = formatKm(card.distance_km)
  const rating = formatRating(card.rating, card.rating_count)

  return (
    <div className="hunt-screen hunt-swipe">
      {/* Şimdiki + sonraki kart aynı anahtarla kalır: sonraki kartın fotoğrafı önceden
          yüklenir ve öne geçince DOM düğümü korunduğu için tekrar istenmez (no-store). */}
      {[card, next].map((p, k) => p ? (
        <div
          key={p.id}
          className={`hunt-full-wrap${k ? ' is-next' : ''}`}
          aria-hidden={k ? true : undefined}
          style={k === 0 && dx ? { transform: `translateX(${dx}px) rotate(${dx / 24}deg)`, transition: 'none' } : undefined}
          onPointerDown={k === 0 ? down : undefined}
          onPointerMove={k === 0 ? move : undefined}
          onPointerUp={k === 0 ? up : undefined}
          onPointerCancel={k === 0 ? up : undefined}
        >
          <PlaceCard place={p} className="hunt-full" eager wordSize={88}>
            {k === 0 ? (
              <div className="hunt-swipe-info">
                <div className="nm">
                  {card.name}{km ? <> <span>{km.replace(' ', '')}</span></> : null}
                </div>
                {card.address ? (
                  <div className="hunt-address">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /></svg>
                    <span>{card.address}</span>
                  </div>
                ) : null}
                <div className="hunt-chip-row">
                  {card.cuisine ? <span className="gl pill">{card.cuisine}</span> : null}
                  {rating ? <span className="gl pill">{rating}</span> : null}
                  {card.verified ? <span className="gl pill">Doğrulandı</span> : null}
                </div>
              </div>
            ) : null}
          </PlaceCard>
        </div>
      ) : null)}

      <div className="hunt-topbar">
        <button type="button" className="gl cb hunt-icon-btn" onClick={onBack} aria-label="Geri">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="gl hunt-dots" aria-hidden="true">
          {dots.map(({ p, i }) => (
            <div key={i} className={i === 2 ? 'is-current' : i < 2 ? 'is-past' : ''}
              style={{ background: p ? categoryVisual(p.cuisine).tone : 'transparent' }} />
          ))}
        </div>
        <div className="gl pill">{state.index + 1}/{deck.length}</div>
      </div>

      <div className="hunt-swipe-actions">
        <button type="button" className="gl cb" style={{ width: 58, height: 58 }} onClick={() => onDecide('skip')} aria-label="Geç">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <button type="button" className="cb hunt-like" onClick={() => onDecide('like')} aria-label="İsterim">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" /></svg>
        </button>
        <a className="gl cb" style={{ width: 58, height: 58 }} href={directionsUrl(card)} target="_blank" rel="noopener noreferrer" aria-label="Yol tarifi">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="6" r="2.5" /><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" /></svg>
        </a>
      </div>
    </div>
  )
}
