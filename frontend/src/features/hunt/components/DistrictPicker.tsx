export type District = { name: string; lat: number; lng: number }

// backend/config/istanbul.js içindeki Anadolu yakası ilçeleriyle aynı (ad, merkez).
export const ANATOLIAN_DISTRICTS: District[] = [
  { name: 'Kadıköy', lat: 40.987, lng: 29.036 },
  { name: 'Üsküdar', lat: 41.025, lng: 29.03 },
  { name: 'Ataşehir', lat: 40.985, lng: 29.11 },
  { name: 'Ümraniye', lat: 41.025, lng: 29.097 },
  { name: 'Maltepe', lat: 40.933, lng: 29.135 },
  { name: 'Kartal', lat: 40.897, lng: 29.19 },
  { name: 'Pendik', lat: 40.878, lng: 29.234 },
  { name: 'Tuzla', lat: 40.816, lng: 29.301 },
  { name: 'Sancaktepe', lat: 41.002, lng: 29.231 },
  { name: 'Sultanbeyli', lat: 40.96, lng: 29.267 },
  { name: 'Çekmeköy', lat: 41.035, lng: 29.175 },
  { name: 'Beykoz', lat: 41.125, lng: 29.095 },
  { name: 'Şile', lat: 41.176, lng: 29.613 },
  { name: 'Adalar', lat: 40.876, lng: 29.091 },
]

type Props = {
  message: string
  current?: string | null
  onPick: (d: District) => void
  onClose?: () => void
}

export default function DistrictPicker({ message, current, onPick, onClose }: Props) {
  return (
    <div className="hunt-sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="hunt-picker-title">
      <div className="hunt-sheet gl">
        <div className="hunt-row-between">
          <h2 id="hunt-picker-title" className="nm" style={{ fontSize: 26, margin: 0 }}>
            İlçeni <span>seç</span>
          </h2>
          {onClose ? (
            <button type="button" className="gl cb" style={{ width: 38, height: 38 }} onClick={onClose} aria-label="Kapat">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          ) : null}
        </div>
        <p className="hunt-muted" style={{ margin: '8px 0 14px' }}>{message}</p>
        <div className="hunt-districts">
          {ANATOLIAN_DISTRICTS.map(d => (
            <button
              key={d.name}
              type="button"
              className={`pill hunt-chip${current === d.name ? ' is-on' : ''}`}
              onClick={() => onPick(d)}
            >
              {d.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
