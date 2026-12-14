import type { HuntPlace } from '../types'
import PlaceCard, { formatKm } from '../components/PlaceCard'

/** "6'sını", "4'ünü", "5'ini" … — sayının okunuşuna göre belirtme hâli + iyelik. */
export function accusativeCount(n: number): string {
  const ones = n % 10
  const tens = Math.floor(n / 10) % 10
  // Son okunan kelime: birler basamağı, yoksa onlar, yoksa yüz/bin.
  const ONES = ['', 'ini', 'sini', 'ünü', 'ünü', 'ini', 'sını', 'sini', 'ini', 'unu']
  const TENS = ['', 'unu', 'sini', 'unu', 'ını', 'sini', 'ını', 'ini', 'ini', 'ını']
  const suffix = ones ? ONES[ones] : tens ? TENS[tens] : n % 1000 === 0 ? 'ini' : 'ünü'
  return `${n}'${suffix}`
}

type Props = {
  liked: HuntPlace[]
  total: number
  onTournament: () => void
  onPick: (p: HuntPlace) => void
  onAgain: () => void
}

const HEIGHTS = [[190, 130, 160], [130, 190, 160]]

export default function Liked({ liked, total, onTournament, onPick, onAgain }: Props) {
  const n = liked.length
  const canTournament = n >= 4
  const cols: HuntPlace[][] = [[], []]
  liked.forEach((p, i) => cols[i % 2].push(p))

  return (
    <div className="hunt-screen hunt-liked">
      <div className="hunt-row-between" style={{ alignItems: 'flex-end', padding: '0 4px' }}>
        <h1 className="nm" style={{ fontSize: 30, margin: 0 }}>Beğendiklerin <span>{n}</span></h1>
        <div className="hunt-muted-sm">{total} karttan</div>
      </div>

      {n === 0 ? (
        <div className="hunt-empty">
          <p className="hunt-muted">Bu turda hiçbirini beğenmedin. Başka bir kategoriyle tekrar dene.</p>
          <button type="button" className="hunt-btn hunt-btn-accent" onClick={onAgain}>Tekrar</button>
        </div>
      ) : (
        <div className="hunt-mosaic">
          {cols.map((col, c) => (
            <div key={c} className="hunt-mosaic-col">
              {col.map((p, i) => (
                <button key={p.id} type="button" className="hunt-tile" onClick={() => onPick(p)}
                  style={{ height: HEIGHTS[c][i % 3] }} aria-label={`${p.name} seç`}>
                  <PlaceCard place={p} className="hunt-fill" wordSize={30}>
                    <div className="hunt-tile-info">
                      <div className="nm" style={{ fontSize: 16, letterSpacing: '-.4px' }}>{p.name}</div>
                      <div className="hunt-tile-sub">{[formatKm(p.distance_km), 'açık'].filter(Boolean).join(' · ')}</div>
                    </div>
                  </PlaceCard>
                </button>
              ))}
              {c === 1 ? (
                canTournament ? (
                  <button type="button" className="hunt-tile hunt-tile-cta" onClick={onTournament}>
                    Bu {accusativeCount(n)}<br />turnuvaya sok
                  </button>
                ) : (
                  <button type="button" className="hunt-tile hunt-tile-cta" onClick={onAgain}>
                    Turnuva için en az 4 gerek<br />Tekrar
                  </button>
                )
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
