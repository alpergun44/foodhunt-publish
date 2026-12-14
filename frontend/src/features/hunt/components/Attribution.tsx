type Props = { source: 'google' | 'seed'; photoBy?: string }

/** Google verisi gösteren her kartta "Google Maps" (+ fotoğraf sahibi). */
export default function Attribution({ source, photoBy }: Props) {
  if (source !== 'google') return null
  return (
    <div className="hunt-attr">
      <span>Google Maps</span>
      {photoBy ? <span>Foto: {photoBy}</span> : null}
    </div>
  )
}
