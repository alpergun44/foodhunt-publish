import { useEffect, useState } from 'react'
import { api, type HuntCategory, type HuntRow } from '../../../api'
import type { Mode } from '../types'
import { bracketSize } from '../bracket'
import { categoryVisual } from '../categoryVisual'
import { sizeLabel } from './Bracket'
import cityMap from '../assets/city-map.svg'

export type GroundStatus = 'locating' | 'loading' | 'ok' | 'error'

type Props = {
  status: GroundStatus
  areaLabel: string
  radiusKm: number
  places: HuntRow[]
  openCount: number
  source: 'google' | 'seed'
  errorText: string
  category: string
  mode: Mode
  onCategory: (id: string) => void
  onMode: (m: Mode) => void
  onStart: () => void
  onLocate: () => void
  onPickArea: () => void
}

// Tuvaldeki iğne koordinatları (304×400 harita üzerinde).
const PINS: [number, number][] = [[92, 70], [212, 150], [70, 215], [206, 262]]
const FALLBACK_TONES = ['#5a3a24', '#3d4a2a', '#4a2c28', '#5e4630']

const MODES: { id: Mode; label: string; premium?: boolean }[] = [
  { id: 'swipe', label: 'Kaydır' },
  { id: 'b16', label: "16'lı" },
  { id: 'b32', label: "32'li", premium: true },
]

export function startLabel(mode: Mode, count: number): { text: string; ok: boolean } {
  if (mode === 'swipe') return count > 0 ? { text: `${count} kartı kaydır`, ok: true } : { text: 'Mekan yok', ok: false }
  const size = bracketSize(count, mode === 'b32' ? 32 : 16)
  return size ? { text: `${sizeLabel(size)} turnuvayı başlat`, ok: true } : { text: 'Turnuva için en az 4 mekan gerek', ok: false }
}

/** Başlıktaki "açık" yalnızca Google açık olduğunu doğruladıysa; örnek (seed) veride yok. */
export function openTail(source: 'google' | 'seed'): string | null {
  return source === 'google' ? 'açık' : null
}

/** Seçilen turnuva mekan sayısından büyükse: "30 açık mekan · 16'lı oynanır" (seed: "30 mekan · …"). */
export function sizeNote(mode: Mode, open: number, source: 'google' | 'seed' = 'google'): string | null {
  if (mode === 'swipe') return null
  const wanted = mode === 'b32' ? 32 : 16
  const size = bracketSize(open, wanted)
  const what = source === 'google' ? 'açık mekan' : 'mekan'
  return size && size < wanted ? `${open} ${what} · ${sizeLabel(size)} oynanır` : null
}

export default function Ground(p: Props) {
  const [cats, setCats] = useState<HuntCategory[]>([])
  useEffect(() => {
    let alive = true
    api.getCategories()
      .then(list => { if (alive) setCats([...list].sort((a, b) => Number(b.all) - Number(a.all))) })
      .catch(() => { /* kategoriler olmadan da oynanır */ })
    return () => { alive = false }
  }, [])

  const tones = p.places.slice(0, 4).map(x => categoryVisual(x.cuisine).tone)
  const count = p.places.length
  const start = startLabel(p.mode, count)
  const busy = p.status === 'locating' || p.status === 'loading'

  return (
    <div className="hunt-screen hunt-ground">
      <div className="hunt-map" aria-hidden="true">
        <img src={cityMap} alt="" draggable={false} />
        {PINS.map(([x, y], i) => (
          <div key={i}>
            <div className={`hunt-pin${i === 3 ? ' is-accent' : ''}`} style={{ left: `${(x / 304) * 100}%`, top: `${((y - 23) / 400) * 100}%`, background: tones[i] ?? FALLBACK_TONES[i] }} />
            <div className="hunt-pin-dot" style={{ left: `${(x / 304) * 100}%`, top: `${((y - 5) / 400) * 100}%` }} />
          </div>
        ))}
      </div>

      <div className="hunt-topbar">
        <button type="button" className="gl cb hunt-icon-btn" onClick={p.onLocate} aria-label="Konumum">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>
        </button>
        <button type="button" className="gl pill hunt-pill-btn" onClick={p.onPickArea}>
          {p.areaLabel || 'Konum'} · {p.radiusKm} km
        </button>
        <button type="button" className="gl cb hunt-icon-btn" onClick={p.onPickArea} aria-label="Bölge seç">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>
        </button>
      </div>

      <div className="gl hunt-ground-card">
        <div className="hunt-row-between">
          <div className="nm" style={{ fontSize: 24 }} aria-live="polite">
            {p.status === 'locating' ? <>Konum <span>alınıyor</span></>
              : p.status === 'loading' ? <>Mekanlar <span>aranıyor</span></>
              : p.status === 'error' ? <>Bir <span>sorun var</span></>
              : openTail(p.source) ? <>{p.openCount} mekan <span>{openTail(p.source)}</span></> : <>{p.openCount} mekan</>}
          </div>
          <div className="hunt-stack">
            {tones.slice(0, 3).map((t, i) => <div key={i} style={{ background: t }} />)}
          </div>
        </div>
        {p.status === 'error' ? <p className="hunt-muted" style={{ margin: 0 }}>{p.errorText}</p> : null}

        {cats.length > 0 ? (
          <div className="hunt-chips" role="group" aria-label="Kategori">
            {cats.map(c => (
              <button key={c.id} type="button" className={`pill hunt-chip${p.category === c.id ? ' is-on' : ''}`}
                aria-pressed={p.category === c.id} onClick={() => p.onCategory(c.id)} disabled={busy}>
                {c.short}
              </button>
            ))}
          </div>
        ) : null}

        <div className="hunt-seg" role="group" aria-label="Oyun">
          {MODES.map(m => (
            <button key={m.id} type="button" className={p.mode === m.id ? 'is-on' : ''} aria-pressed={p.mode === m.id}
              onClick={() => p.onMode(m.id)} style={{ flex: m.id === 'swipe' ? 1.2 : 1 }}>
              {m.label}{m.premium ? <span className="hunt-premium">Premium</span> : null}
            </button>
          ))}
        </div>

        {p.status === 'ok' && sizeNote(p.mode, count, p.source) ? <div className="hunt-muted-sm hunt-size-note">{sizeNote(p.mode, count, p.source)}</div> : null}
        <button type="button" className="hunt-btn hunt-btn-accent" disabled={busy || !start.ok || p.status !== 'ok'} onClick={p.onStart}>
          {busy ? 'Bekle…' : start.text}
        </button>
      </div>
    </div>
  )
}
