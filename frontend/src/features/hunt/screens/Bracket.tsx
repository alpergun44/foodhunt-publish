import type { HuntPlace } from '../types'
import { currentMatch, roundLabel, type BracketState } from '../bracket'
import PlaceCard, { formatKm } from '../components/PlaceCard'

/** "4'lü", "8'li", "16'lı", "32'li" */
export function sizeLabel(n: number): string {
  const s: Record<number, string> = { 4: "'lü", 8: "'li", 16: "'lı", 32: "'li" }
  return `${n}${s[n] ?? "'li"}`
}

type Props = {
  state: BracketState
  onPick: (id: string) => void
  onBack: () => void
}

function Contender({ place, onPick }: { place: HuntPlace; onPick: (id: string) => void }) {
  const km = formatKm(place.distance_km)
  return (
    <button type="button" className="hunt-vs-card" onClick={() => onPick(place.id)} aria-label={`${place.name} seç`}>
      <PlaceCard place={place} className="hunt-fill" eager wordSize={56}>
        <div className="hunt-vs-info">
          <div className="nm" style={{ fontSize: 26 }}>
            {place.name}{km ? <> <span>{km.replace(' ', '')}</span></> : null}
          </div>
        </div>
      </PlaceCard>
    </button>
  )
}

export default function Bracket({ state, onPick, onBack }: Props) {
  const match = currentMatch(state)
  if (!match) return null
  const remaining = state.round.length - state.match
  const out = state.size - remaining

  return (
    <div className="hunt-screen hunt-bracket">
      <div className="hunt-row-between" style={{ padding: '0 4px' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="gl cb hunt-icon-btn" style={{ width: 34, height: 34 }} onClick={onBack} aria-label="Geri">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <div className="gl pill">{roundLabel(state)} · {sizeLabel(state.size)}</div>
        </div>
        <div className="hunt-muted-sm">{remaining} kaldı</div>
      </div>

      <div className="hunt-contenders" aria-hidden="true">
        {Array.from({ length: state.size }, (_, i) => (
          <div key={i} className={i < out ? 'is-out' : i < out + 2 ? 'is-on' : ''} />
        ))}
      </div>

      <div className="hunt-vs">
        <Contender key={match[0].id} place={match[0]} onPick={onPick} />
        <div className="hunt-vs-badge" aria-hidden="true">VS</div>
        <Contender key={match[1].id} place={match[1]} onPick={onPick} />
      </div>
    </div>
  )
}
