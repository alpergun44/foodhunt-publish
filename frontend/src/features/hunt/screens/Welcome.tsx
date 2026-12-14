type Props = { onStart: () => void }

const Blob = ({ w, bg }: { w: number; bg: string }) => (
  <span className="hunt-blob" style={{ width: w, background: bg }} aria-hidden="true" />
)

export default function Welcome({ onStart }: Props) {
  return (
    <div className="hunt-screen hunt-welcome">
      <div className="hunt-welcome-bg" aria-hidden="true">NE YESEM</div>
      <div className="hunt-row-between">
        <div className="hunt-brand">FoodHunt</div>
        <div className="gl pill">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--hunt-accent)" strokeWidth="2.6" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
          Anadolu yakası
        </div>
      </div>

      <div>
        <h1 className="hunt-headline">
          Ne <Blob w={62} bg="#5a3a24" /> yesem?<br />
          Bir <Blob w={40} bg="#3d4a2a" /> dakika,<br />
          <span className="hunt-accent-text">tek</span> <Blob w={70} bg="#4a2c28" /><br />
          kazanan.
        </h1>
        <p className="hunt-lede">Yakınındaki açık mekanlar ya kartta kaydırılır ya da 16'lı, 32'li turnuvada kapışır.</p>
      </div>

      <div className="hunt-actions">
        <button type="button" className="hunt-btn hunt-btn-accent" onClick={onStart}>Ava başla</button>
        <button type="button" className="hunt-btn gl" disabled aria-disabled="true">
          Grup odası <span className="hunt-soon">Yakında</span>
        </button>
      </div>
    </div>
  )
}
