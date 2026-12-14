import { useEffect, useState } from 'react'
import './hunt.css'
import { api, OutOfAreaError, type HuntResult, type HuntRow } from '../../api'
import { useGeolocation, type GeoPosition } from '../../hooks/useGeolocation'
import type { HuntPlace, Mode } from './types'
import { bracketSize, champion, createBracket, pick, type BracketState } from './bracket'
import { isDone, swipe, swipeInit, undo, type SwipeDecision, type SwipeState } from './swipe'
import DistrictPicker, { type District } from './components/DistrictPicker'
import Welcome from './screens/Welcome'
import Ground, { type GroundStatus } from './screens/Ground'
import Swipe from './screens/Swipe'
import Liked from './screens/Liked'
import Bracket from './screens/Bracket'
import Winner from './screens/Winner'
import { bracketStartEvent, bracketEndEvent, likedPickEvent, type BracketOrigin } from './gameEvents'

type Screen = 'welcome' | 'ground' | 'swipe' | 'liked' | 'bracket' | 'winner'
type Loc = { lat: number; lng: number; label: string | null }
type Data = { status: 'idle' | 'loading' | 'ok' | 'error'; places: HuntRow[]; meta: HuntResult['meta'] | null; error: string }

const RADIUS_M = 2000
const LIMIT = 32
const NO_LOCATION = 'Konumunu alamadık. İlçeni seç, oradan başlayalım.'
const MANUAL = 'Oyunu hangi ilçede oynayalım?'
const LOAD_FAILED = 'Mekanlar yüklenemedi. Biraz sonra tekrar dene.'

/**
 * Hook İstanbul merkezine (Avrupa yakası, accuracy 50000) düşer; hata, izin reddi
 * ya da o kaba konum "konum yok" sayılır — /api/nearby'e asla gönderilmez.
 */
export function usableFix(g: { position: GeoPosition | null; error: string | null; permissionDenied: boolean }): { lat: number; lng: number } | null {
  if (!g.position || g.error || g.permissionDenied || !(g.position.accuracy < 50000)) return null
  return { lat: g.position.lat, lng: g.position.lng }
}

export default function Hunt() {
  const geo = useGeolocation(false)
  const [screen, setScreen] = useState<Screen>('welcome')
  const [locating, setLocating] = useState(false)
  const [loc, setLoc] = useState<Loc | null>(null)
  const [picker, setPicker] = useState<string | null>(null)
  const [category, setCategory] = useState('hepsi')
  const [mode, setMode] = useState<Mode>('b16')
  const [data, setData] = useState<Data>({ status: 'idle', places: [], meta: null, error: '' })
  const [swipeState, setSwipeState] = useState<SwipeState | null>(null)
  const [bracket, setBracket] = useState<BracketState | null>(null)
  const [bracketOrigin, setBracketOrigin] = useState<BracketOrigin>('b16')
  const [winner, setWinner] = useState<HuntPlace | null>(null)

  const area = data.meta?.ilce ?? loc?.label ?? null

  const locate = () => {
    if (!geo.supported) { setPicker(NO_LOCATION); return }
    setLocating(true)
    geo.refresh()
  }

  useEffect(() => {
    if (!locating || geo.loading) return
    setLocating(false)
    const fix = usableFix(geo)
    if (fix) { setLoc({ ...fix, label: null }); setPicker(null) }
    else setPicker(NO_LOCATION)
  }, [locating, geo.loading, geo.position, geo.error, geo.permissionDenied]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!loc) return
    let alive = true
    setData(d => ({ ...d, status: 'loading', error: '' }))
    api.getHunt(loc.lat, loc.lng, { radius: RADIUS_M, limit: LIMIT, category })
      .then(r => { if (alive) setData({ status: 'ok', places: r.restaurants, meta: r.meta, error: '' }) })
      .catch(e => {
        if (!alive) return
        const msg = e instanceof OutOfAreaError ? e.message : LOAD_FAILED
        setData({ status: 'error', places: [], meta: null, error: msg })
        if (e instanceof OutOfAreaError) setPicker(msg)
      })
    return () => { alive = false }
  }, [loc, category])

  const onWelcomeStart = () => {
    setScreen('ground')
    if (!loc) locate()
  }

  const onPickDistrict = (d: District) => {
    setLoc({ lat: d.lat, lng: d.lng, label: d.name })
    setPicker(null)
  }

  const startBracket = (places: HuntPlace[], wanted: 16 | 32, origin: BracketOrigin) => {
    const size = bracketSize(places.length, wanted)
    if (!size) return
    setBracket(createBracket(places, size))
    setBracketOrigin(origin)
    setScreen('bracket')
    const ev = bracketStartEvent(origin)
    if (ev) api.trackEvent(ev, { mode: origin, area, total_count: places.length })
  }

  const onStart = () => {
    if (mode === 'swipe') {
      if (data.places.length === 0) return
      setSwipeState(swipeInit(data.places))
      setScreen('swipe')
      api.trackEvent('game_start', { mode, area, total_count: data.places.length })
    } else {
      startBracket(data.places, mode === 'b32' ? 32 : 16, mode)
    }
  }

  // Fonksiyonel güncelleme: hızlı art arda basışlar en güncel durumun üzerine yazılır.
  const onDecide = (d: SwipeDecision) => {
    setSwipeState(s => (s && !isDone(s) ? swipe(s, d) : s))
  }

  const onSwipeBack = () => {
    if (swipeState && swipeState.history.length > 0) setSwipeState(s => (s ? undo(s) : s))
    else setScreen('ground')
  }

  // Deste bittiğinde (yalnızca kaydırma ekranındayken bir kez) Beğendiklerin'e geç.
  useEffect(() => {
    if (screen !== 'swipe' || !swipeState || !isDone(swipeState)) return
    setScreen('liked')
    api.trackEvent('game_complete', { mode: 'swipe', area, total_count: swipeState.deck.length, extra: { liked_count: swipeState.liked.length } })
  }, [screen, swipeState]) // eslint-disable-line react-hooks/exhaustive-deps

  const onBracketPick = (id: string) => {
    if (!bracket) return
    const next = pick(bracket, id)
    setBracket(next)
    const champ = champion(next)
    if (champ) {
      setWinner(champ)
      setScreen('winner')
      api.trackEvent(bracketEndEvent(bracketOrigin), { mode: bracketOrigin === 'liked' ? 'liked_bracket' : 'bracket', area, total_count: next.size, extra: { size: next.size, winner_place_id: champ.google_place_id ?? null } })
    }
  }

  const toGround = () => setScreen('ground')

  const groundStatus: GroundStatus = !loc || locating ? 'locating'
    : data.status === 'ok' ? 'ok' : data.status === 'error' ? 'error' : 'loading'

  return (
    <div className="hunt">
      <div className="hunt-phone">
        {screen === 'welcome' && <Welcome onStart={onWelcomeStart} />}
        {screen === 'ground' && (
          <Ground
            status={groundStatus}
            areaLabel={area ?? ''}
            radiusKm={RADIUS_M / 1000}
            places={data.places}
            openCount={data.meta?.open_count ?? data.places.length}
            source={data.meta?.source ?? 'seed'}
            errorText={data.error}
            category={category}
            mode={mode}
            onCategory={setCategory}
            onMode={setMode}
            onStart={onStart}
            onLocate={locate}
            onPickArea={() => setPicker(MANUAL)}
          />
        )}
        {screen === 'swipe' && swipeState && !isDone(swipeState) && (
          <Swipe state={swipeState} onDecide={onDecide} onBack={onSwipeBack} />
        )}
        {screen === 'liked' && swipeState && (
          <Liked
            liked={swipeState.liked}
            total={swipeState.deck.length}
            onTournament={() => startBracket(swipeState.liked, 32, 'liked')}
            onPick={p => {
              setWinner(p)
              setScreen('winner')
              api.trackEvent(likedPickEvent, { mode: 'liked_pick', area, total_count: swipeState.liked.length, extra: { liked_count: swipeState.liked.length, winner_place_id: p.google_place_id ?? null } })
            }}
            onAgain={toGround}
          />
        )}
        {screen === 'bracket' && bracket && <Bracket state={bracket} onPick={onBracketPick} onBack={toGround} />}
        {screen === 'winner' && winner && <Winner place={winner} onAgain={toGround} />}

        {picker !== null && screen === 'ground' && (
          <DistrictPicker
            message={picker}
            current={loc?.label ?? null}
            onPick={onPickDistrict}
            onClose={loc && data.status !== 'error' ? () => setPicker(null) : undefined}
          />
        )}
      </div>
    </div>
  )
}
