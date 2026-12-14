/**
 * FoodHunt — Yemek Yakalama Rehberi
 * Phase router (landing / note / game / results) + state
 *
 * Akış: Av sahası (kategori) seç → konum/yarıçap → restoranlar ikili eşleşir →
 * özelliklerine bakarak yarıştır → şampiyonu YAKALA → sipariş/yol.
 */
import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { api, authApi, Restaurant, InspirationCard, PublicRegion, HuntCategory, safeGetItem } from '../api'
import { useGeolocation } from '../hooks/useGeolocation'
import { hapticImpact, hapticNotification, configureStatusBar, hideSplashScreen } from '../utils/native'
import { playPickSound, playVictorySound, playRoundCompleteSound, isSoundEnabled, toggleSound } from '../utils/sound'

import { CookieConsent }    from '../components/ui/CookieConsent'
import { Onboarding, shouldShowOnboarding } from '../components/ui/Onboarding'
import { NoRestaurantsFound } from '../components/ui/EmptyState'
import { IOSInstallBanner } from '../components/ui/IOSInstallBanner'
import { ThemeToggle }      from '../components/ui/ThemeToggle'
import { Icon }             from '../components/ui/Icons'

import { Confetti }          from '../features/tournament/Confetti'
import { BattleLoadingSkeleton } from '../features/tournament/BattleLoadingSkeleton'
import { getRoundName, createPairs, PLACEHOLDER_IMG, FALLBACK_CATEGORIES, suggestedCategory, formatKm } from '../features/tournament/constants'

import { ShareModal }  from '../features/share/ShareModal'

type Size = 8 | 16 | 32
const RADII = [1, 3, 5, 10] as const

// ─── Main App ────────────────────────────────────────────────────────────────
export default function App() {
  // ── Phase + filter state
  const [phase, setPhase]       = useState<'landing' | 'note' | 'game' | 'results'>('landing')
  const [mode, setMode]         = useState<'browse' | 'nearby'>('browse')
  const [area, setArea]         = useState<string | null>(null)
  const [category, setCategory] = useState<string>('hepsi')
  const [radiusKm, setRadiusKm] = useState<number>(3)
  const [size, setSize]         = useState<Size>(8)

  // ── Data lists
  const [categories, setCategories] = useState<HuntCategory[]>(FALLBACK_CATEGORIES)
  const [areas, setAreas]       = useState<{ area: string; count: number }[]>([])
  const [regions, setRegions]   = useState<PublicRegion[]>([])

  // ── Tournament state
  const [restaurants, setRestaurants]   = useState<Restaurant[]>([])
  const [eliminated, setEliminated]     = useState<Restaurant[]>([])
  const [roundMatches, setRoundMatches] = useState<Restaurant[][]>([])
  const [matchIndex, setMatchIndex]     = useState(0)
  const [roundIndex, setRoundIndex]     = useState(0)
  const [roundWinners, setRoundWinners] = useState<Restaurant[]>([])
  const [totalRounds, setTotalRounds]   = useState(0)
  const [totalCount, setTotalCount]     = useState(0)
  const [roundTransition, setRoundTransition] = useState(false)

  // ── UI state
  const [inspiration, setInspiration]   = useState<InspirationCard | null>(null)
  const [apiError, setApiError]         = useState<string | null>(null)
  const [loading, setLoading]           = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [nearbyMeta, setNearbyMeta]     = useState<{ area_detected: string | null; google_count: number; seed_count: number } | null>(null)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [serverDown, setServerDown]     = useState(false)
  const [showConfetti, setShowConfetti] = useState(false)
  const [soundOn, setSoundOn]           = useState(isSoundEnabled())
  const [tournamentInfo, setTournamentInfo] = useState<{ used: number; limit: number; remaining: number; can_play: boolean } | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const pickLockRef = useRef(false)

  // Geolocation — kullanıcı "Konumum"a basınca
  const geo = useGeolocation(false)

  // Derived state
  const champion   = useMemo(() => (restaurants.length === 1 ? restaurants[0] : null), [restaurants])
  const runnerUp   = useMemo(() => (eliminated.length > 0 ? eliminated[eliminated.length - 1] : null), [eliminated])
  const thirdPlace = useMemo(() => (eliminated.length > 1 ? eliminated[eliminated.length - 2] : null), [eliminated])
  const activeCategory = useMemo(() => categories.find(c => c.id === category) || categories[categories.length - 1], [categories, category])

  // ─── Mount ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const controller = new AbortController()
    configureStatusBar()
    hideSplashScreen()

    fetch('/api/health', { signal: controller.signal })
      .then(r => { if (!r.ok) setServerDown(true) })
      .catch(e => { if (e.name !== 'AbortError') setServerDown(true) })

    if (shouldShowOnboarding()) setShowOnboarding(true)

    api.trackEvent('page_view')
    api.getCategories().then(list => {
      if (Array.isArray(list) && list.length) {
        setCategories(list)
        const s = suggestedCategory(list)
        if (s) setCategory(s.id)
      }
    }).catch(() => {
      const s = suggestedCategory(FALLBACK_CATEGORIES)
      if (s) setCategory(s.id)
    })
    api.getAreas().then(setAreas).catch(e => { if (e.name !== 'AbortError') setApiError('Bağlantı hatası. Tekrar deneyin.') })
    api.getRegions().then(setRegions).catch(() => {})

    const userToken = safeGetItem('local', 'foodhunt_token')
    if (userToken) {
      fetch('/api/auth/me', { headers: { Authorization: `Bearer ${userToken}` }, signal: controller.signal })
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data) setTournamentInfo({
            used:      data.daily_tournaments || 0,
            limit:     data.daily_limit       || 3,
            remaining: Math.max(0, (data.daily_limit || 3) - (data.daily_tournaments || 0)),
            can_play:  data.can_play !== false,
          })
        })
        .catch(() => {})
    }
    return () => controller.abort()
  }, [])

  // Bölge değişince kategori sayımlarını tazele
  useEffect(() => {
    if (mode !== 'browse') return
    api.getCategories(area || undefined).then(list => { if (Array.isArray(list) && list.length) setCategories(list) }).catch(() => {})
  }, [area, mode])

  // ─── Handlers ──────────────────────────────────────────────────────────
  const handleNearbyMode = useCallback(() => { setMode('nearby'); setArea(null); geo.refresh() }, [geo])
  const handleBrowseMode = useCallback(() => { setMode('browse'); setNearbyMeta(null) }, [])

  const handleStart = useCallback(async () => {
    setLoading(true); setApiError(null)
    try {
      abortRef.current?.abort()
      abortRef.current = new AbortController()

      let data: Restaurant[]
      if (mode === 'nearby' && geo.position) {
        const result = await api.getNearby(geo.position.lat, geo.position.lng, radiusKm * 1000, size, undefined, undefined, category)
        data = result.restaurants
        setNearbyMeta(result.meta)
      } else {
        data = await api.getCatalog(area || undefined, undefined, size, abortRef.current.signal, undefined, {
          category,
          lat: geo.position?.lat, lng: geo.position?.lng,
        })
      }

      if (data.length < 2) {
        setApiError('Bu sahada yeterli restoran yok. Başka bir saha veya daha geniş yarıçap dene.')
        setLoading(false)
        return
      }

      // Bracket 2'nin kuvveti olmalı
      let n = 2
      while (n * 2 <= data.length && n * 2 <= size) n *= 2
      const shuffled = [...data].sort(() => Math.random() - 0.5).slice(0, n)
      setRestaurants(shuffled); setEliminated([]); setTotalCount(shuffled.length)
      setRoundMatches(createPairs(shuffled))
      setMatchIndex(0); setRoundIndex(0); setRoundWinners([])
      setTotalRounds(Math.log2(shuffled.length))

      try {
        const card = await api.getInspiration()
        if (card?.text) { setInspiration(card); setPhase('note') }
        else setPhase('game')
      } catch { setPhase('game') }
      api.trackEvent('game_start', { area, category, count: n, mode, radius_km: mode === 'nearby' ? radiusKm : null, ...(geo.position ? { lat: geo.position.lat, lng: geo.position.lng } : {}) })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setApiError('Bağlantı hatası. Tekrar deneyin.')
    } finally { setLoading(false) }
  }, [area, category, mode, geo.position, radiusKm, size])

  const handlePick = useCallback((winner: Restaurant) => {
    if (pickLockRef.current) return
    pickLockRef.current = true
    hapticImpact('medium')
    playPickSound()

    const currentPair = roundMatches[matchIndex]
    const loser = currentPair[0].id === winner.id ? currentPair[1] : currentPair[0]
    const newWinners = [...roundWinners, winner]
    setEliminated(prev => [...prev, loser])

    if (matchIndex + 1 >= roundMatches.length) {
      if (newWinners.length === 1) {
        setRestaurants(newWinners)
        setPhase('results')
        setShowConfetti(true)
        setTimeout(() => setShowConfetti(false), 4000)
        hapticNotification('success')
        playVictorySound()
        api.trackEvent('game_complete', { champion: winner.name, winner_id: winner.id, total_count: totalCount, area, category, mode })
        const token = safeGetItem('local', 'foodhunt_token')
        if (token) authApi.trackTournamentComplete(token, { champion_id: winner.id }).catch(() => {})
        pickLockRef.current = false
        return
      }
      setRoundTransition(true)
      setRoundWinners(newWinners)
      playRoundCompleteSound()
      setTimeout(() => {
        setRoundMatches(createPairs(newWinners))
        setMatchIndex(0)
        setRoundIndex(prev => prev + 1)
        setRoundWinners([])
        setRestaurants(newWinners)
        setRoundTransition(false)
        pickLockRef.current = false
      }, 700)
    } else {
      setRoundWinners(newWinners)
      setTimeout(() => { setMatchIndex(prev => prev + 1); pickLockRef.current = false }, 250)
    }

    // Pairwise tercih verisi — moat: kim kimi, hangi bağlamda yendi
    api.trackEvent('choice_made', {
      winner_id: winner.id, loser_id: loser.id, winner: winner.name, loser: loser.name,
      round: roundIndex, match_index: matchIndex, area, category, mode, total_count: totalCount,
      winner_place_id: winner.google_place_id || null, loser_place_id: loser.google_place_id || null,
    })
  }, [roundMatches, matchIndex, roundWinners, roundIndex, totalCount, area, category, mode])

  const handleRestart = useCallback(() => {
    setPhase('landing')
    setRestaurants([]); setEliminated([])
    setRoundMatches([]); setMatchIndex(0); setRoundIndex(0); setRoundWinners([])
    setTotalRounds(0); setRoundTransition(false); setShowConfetti(false)
  }, [])

  // ───────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-brand-dark text-brand-cream relative">
      {showOnboarding && <Onboarding onComplete={() => setShowOnboarding(false)} />}

      {serverDown && (
        <div className="sticky top-0 z-50 bg-brand-elevated border-b border-brand-line text-brand-cream px-4 py-2.5 text-center text-sm flex items-center justify-center gap-2">
          <Icon.Alert /> Sunucu bakımda. Lütfen daha sonra tekrar dene.
        </div>
      )}
      {apiError && !serverDown && (
        <div className="sticky top-0 z-50 bg-brand-elevated border-b border-brand-line text-brand-cream px-4 py-2.5 text-center text-sm relative">
          {apiError}
          <button onClick={() => setApiError(null)} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-muted hover:text-brand-cream"><Icon.X /></button>
        </div>
      )}

      {phase === 'landing' && (
        <LandingScreen
          soundOn={soundOn}
          toggleSoundClick={() => setSoundOn(toggleSound())}
          categories={categories}
          category={category}
          setCategory={setCategory}
          mode={mode}
          handleBrowseMode={handleBrowseMode}
          handleNearbyMode={handleNearbyMode}
          geo={geo}
          nearbyMeta={nearbyMeta}
          regions={regions}
          areas={areas}
          area={area}
          setArea={setArea}
          radiusKm={radiusKm}
          setRadiusKm={setRadiusKm}
          size={size}
          setSize={setSize}
          tournamentInfo={tournamentInfo}
          loading={loading}
          serverDown={serverDown}
          onStart={handleStart}
        />
      )}

      {phase === 'note' && inspiration && (
        <div className="min-h-screen flex flex-col items-center justify-center px-6 relative">
          <div className="paper-grain" />
          <div className="field-card max-w-sm w-full p-7 text-center animate-fade-in relative z-[2]">
            <p className="eyebrow mb-4">Rehber notu · {activeCategory.label}</p>
            <div className="text-5xl mb-4">{inspiration.emoji}</div>
            <h2 className="font-display text-xl font-bold text-brand-cream leading-snug">{inspiration.text}</h2>
            <button onClick={() => setPhase('game')} className="btn-hunt mt-7">İze düş →</button>
          </div>
        </div>
      )}

      {phase === 'game' && loading && <BattleLoadingSkeleton />}

      {phase === 'game' && !loading && restaurants.length < 2 && (
        <div className="min-h-screen flex items-center justify-center px-4">
          <NoRestaurantsFound onReset={handleRestart} />
        </div>
      )}

      {phase === 'game' && !loading && roundMatches.length > 0 && roundMatches[matchIndex] && !roundTransition && (
        <ArenaMatch
          top={roundMatches[matchIndex][0]}
          bottom={roundMatches[matchIndex][1]}
          onPick={handlePick}
          animating={pickLockRef.current}
          roundName={getRoundName(roundMatches.length * 2, totalCount)}
          totalRounds={totalRounds}
          currentRound={roundIndex}
          matchIndex={matchIndex}
          matchCount={roundMatches.length}
          categoryLabel={activeCategory.label}
          onQuit={handleRestart}
        />
      )}

      {phase === 'game' && !loading && roundTransition && (
        <div className="flex flex-col items-center justify-center min-h-screen animate-fade-in px-6">
          <span className="stamp">Tur bitti</span>
          <h2 className="font-display text-2xl font-extrabold text-brand-cream mt-6">{roundWinners.length} aday kaldı</h2>
          <p className="text-brand-muted text-sm mt-1">{getRoundName(roundWinners.length, totalCount)} başlıyor…</p>
        </div>
      )}

      {phase === 'results' && champion && showConfetti && <Confetti />}
      {phase === 'results' && champion && (
        <ChampionScreen
          champion={champion}
          runnerUp={runnerUp}
          thirdPlace={thirdPlace}
          categoryLabel={activeCategory.label}
          copied={copied}
          onCopy={() => {
            try { navigator.clipboard?.writeText(champion.name) } catch { /* noop */ }
            setCopied(true)
            api.trackEvent('copy_name', { restaurant_id: champion.id })
            setTimeout(() => setCopied(false), 1600)
          }}
          onChannel={(platform) => {
            api.trackEvent('deeplink_click', { platform, restaurant_id: champion.id, restaurant_name: champion.name })
            const token = safeGetItem('local', 'foodhunt_token')
            if (token) authApi.trackDeeplinkOrder(token, { restaurant_id: champion.id, platform }).catch(() => {})
          }}
          onShare={() => { setShareModalOpen(true); api.trackEvent('share_click') }}
          onRestart={handleRestart}
          isGuest={!safeGetItem('local', 'foodhunt_token')}
        />
      )}

      <ShareModal isOpen={shareModalOpen} onClose={() => setShareModalOpen(false)} champion={champion} />
      <CookieConsent />
      <IOSInstallBanner />
    </div>
  )
}

// ─── Landing — av sahası seçimi ──────────────────────────────────────────────
interface LandingProps {
  soundOn: boolean
  toggleSoundClick: () => void
  categories: HuntCategory[]
  category: string
  setCategory: (id: string) => void
  mode: 'browse' | 'nearby'
  handleBrowseMode: () => void
  handleNearbyMode: () => void
  geo: ReturnType<typeof useGeolocation>
  nearbyMeta: { area_detected: string | null; google_count: number; seed_count: number } | null
  regions: PublicRegion[]
  areas: { area: string; count: number }[]
  area: string | null
  setArea: (a: string | null) => void
  radiusKm: number
  setRadiusKm: (r: number) => void
  size: Size
  setSize: (s: Size) => void
  tournamentInfo: { used: number; limit: number; remaining: number; can_play: boolean } | null
  loading: boolean
  serverDown: boolean
  onStart: () => void
}

function LandingScreen(p: LandingProps) {
  const userName = (() => {
    try { return JSON.parse(safeGetItem('local', 'foodhunt_user') || '{}').name?.charAt(0)?.toUpperCase() || '?' }
    catch { return '?' }
  })()
  const startDisabled = p.loading || p.serverDown || (p.tournamentInfo !== null && !p.tournamentInfo.can_play) || (p.mode === 'nearby' && !p.geo.position)
  const active = p.categories.find(c => c.id === p.category)
  const suggested = suggestedCategory(p.categories)
  const hour = new Date().getHours()
  const greeting = hour < 11 ? 'Günaydın avcı' : hour < 17 ? 'İyi günler avcı' : hour < 22 ? 'İyi akşamlar avcı' : 'Gece avı mı?'

  return (
    <div className="min-h-screen relative flex flex-col map-grid">
      <div className="paper-grain" />

      {/* Top bar */}
      <header className="relative z-[2] flex items-center justify-between px-5 pt-5 pb-2 safe-top">
        <div className="flex items-center gap-2">
          <span className="font-display font-extrabold text-[15px] tracking-[0.06em]">FOODHUNT</span>
          <span className="hidden sm:inline text-[10px] font-bold uppercase tracking-[0.18em] text-brand-muted">· Yemek yakalama rehberi</span>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={p.toggleSoundClick} className="text-brand-muted hover:text-brand-cream transition-colors" aria-label={p.soundOn ? 'Sesi kapat' : 'Sesi aç'}>
            {p.soundOn ? <Icon.SoundOn /> : <Icon.SoundOff />}
          </button>
          <ThemeToggle />
          {safeGetItem('local', 'foodhunt_token') ? (
            <a href="/profil" className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-extrabold" style={{ background: 'rgb(var(--ink))', color: 'rgb(var(--bg))' }}>{userName}</a>
          ) : (
            <a href="/giris" className="text-sm font-bold text-brand-cream underline underline-offset-4 decoration-blaze decoration-2">Giriş</a>
          )}
        </div>
      </header>

      {/* Hero */}
      <section className="relative z-[2] px-5 pt-4">
        <p className="eyebrow">{greeting} · İstanbul</p>
        <h1 className="font-display font-extrabold text-[2.3rem] leading-[0.95] tracking-[-0.02em] mt-2 pr-2">
          Bugün ne<br /><span className="blaze-mark">yakalıyoruz?</span>
        </h1>
        <p className="text-brand-muted text-sm mt-3 max-w-[300px] leading-relaxed">
          Bir av sahası seç. Etrafındaki restoranlar özellikleriyle karşına çıkar, sen yarıştırırsın. Sonunda biri yakalanır.
        </p>
      </section>

      {/* Av sahaları */}
      <section className="relative z-[2] px-5 pt-6">
        <div className="flex items-end justify-between mb-3">
          <span className="eyebrow">Av sahası</span>
          {suggested && suggested.id !== p.category && (
            <button onClick={() => p.setCategory(suggested.id)} className="text-[11px] font-bold text-forest underline underline-offset-2">
              Şu saat için: {suggested.short} →
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {p.categories.map(c => {
            const on = c.id === p.category
            const empty = typeof c.count === 'number' && c.count < 2 && p.mode === 'browse'
            return (
              <button
                key={c.id}
                onClick={() => p.setCategory(c.id)}
                className={`${on ? 'field-card' : 'field-card-flat'} field-card-press text-left p-3.5 min-h-[92px] flex flex-col justify-between ${empty ? 'opacity-50' : ''}`}
                style={on ? { background: 'rgb(var(--surface))' } : undefined}
              >
                <div className="flex items-start justify-between">
                  <span className="text-2xl leading-none">{c.emoji}</span>
                  {on && <span className="w-2.5 h-2.5 rounded-full bg-blaze ring-2 ring-ink" />}
                </div>
                <div>
                  <p className="font-display font-bold text-[14px] leading-tight text-brand-cream">{c.label}</p>
                  <p className="text-[11px] text-brand-muted mt-0.5 leading-snug line-clamp-1">
                    {typeof c.count === 'number' && p.mode === 'browse' ? `${c.count} restoran` : c.tagline}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Konum + yarıçap + boyut */}
      <section className="relative z-[2] mt-auto px-5 pt-6 pb-8">
        <div className="field-card p-4">
          <div className="flex gap-2">
            <button onClick={p.handleNearbyMode} className={`chip flex-1 justify-center ${p.mode === 'nearby' ? 'chip-on' : ''}`}><Icon.Crosshair /> Konumum</button>
            <button onClick={p.handleBrowseMode} className={`chip flex-1 justify-center ${p.mode === 'browse' ? 'chip-on' : ''}`}><Icon.MapPin /> İlçe seç</button>
          </div>

          {p.mode === 'nearby' && (
            <div className="mt-3">
              <div className="flex items-center justify-between">
                <span className="eyebrow">Yarıçap</span>
                <span className="text-[11px] text-brand-muted">
                  {p.geo.loading && <span className="animate-pulse">Konum alınıyor…</span>}
                  {p.geo.position && !p.geo.loading && <span className="text-forest font-bold">● {p.nearbyMeta?.area_detected || 'Konum alındı'}</span>}
                  {p.geo.permissionDenied && 'Konum izni yok'}
                </span>
              </div>
              <div className="flex gap-2 mt-2">
                {RADII.map(r => (
                  <button key={r} onClick={() => p.setRadiusKm(r)} className={`chip flex-1 justify-center ${p.radiusKm === r ? 'chip-on' : ''}`}>{r} km</button>
                ))}
              </div>
            </div>
          )}

          {p.mode === 'browse' && (
            <label className="flex items-center justify-between mt-3 pt-3" style={{ borderTop: '1px dashed rgb(var(--border))' }}>
              <span className="eyebrow">İlçe</span>
              <select
                value={p.area || ''}
                onChange={e => p.setArea(e.target.value || null)}
                className="bg-transparent text-right font-bold text-brand-cream text-[15px] focus:outline-none cursor-pointer max-w-[60%]"
              >
                <option value="" className="bg-brand-surface">Tüm İstanbul</option>
                {p.regions.length > 0
                  ? p.regions.map(r => {
                      const ad = p.areas.find(a => a.area === r.ilce)
                      return <option key={r.ilce} value={r.ilce} className="bg-brand-surface">{r.ilce}{ad ? ` (${ad.count})` : ''}</option>
                    })
                  : p.areas.map(a => <option key={a.area} value={a.area} className="bg-brand-surface">{a.area} ({a.count})</option>)
                }
              </select>
            </label>
          )}

          <div className="flex items-center justify-between mt-3 pt-3" style={{ borderTop: '1px dashed rgb(var(--border))' }}>
            <span className="eyebrow">Aday sayısı{p.tournamentInfo ? ' · hak' : ''}</span>
            <div className="flex items-center gap-3 text-[15px] font-bold">
              {([8, 16, 32] as const).map(n => (
                <button key={n} onClick={() => p.setSize(n)} className={n === p.size ? 'text-brand-cream underline underline-offset-4 decoration-blaze decoration-[3px]' : 'text-brand-muted'}>{n}</button>
              ))}
              {p.tournamentInfo && <span className="text-brand-muted tabular-nums">· {p.tournamentInfo.remaining}/{p.tournamentInfo.limit}</span>}
            </div>
          </div>
        </div>

        <button onClick={p.onStart} disabled={startDisabled} className="btn-hunt mt-4">
          {p.loading ? 'Saha taranıyor…' : <>{active?.emoji} Avı başlat</>}
        </button>
        {p.mode === 'nearby' && !p.geo.position && !p.geo.loading && (
          <p className="text-center text-brand-muted text-xs pt-2">Konum gelince av başlar — ya da ilçe seç</p>
        )}
        {p.tournamentInfo && !p.tournamentInfo.can_play && (
          <p className="text-center text-brand-muted text-xs pt-2">Günlük hak doldu — yarın yenilenir</p>
        )}
      </section>
    </div>
  )
}

// ─── Özellik kartı parçaları ────────────────────────────────────────────────
function Price({ level }: { level?: number }) {
  const n = Math.max(1, Math.min(4, level || 2))
  return <span className="tabular-nums"><span className="text-brand-cream">{'₺'.repeat(n)}</span><span className="text-brand-muted/50">{'₺'.repeat(4 - n)}</span></span>
}

function ratingText(r: Restaurant) {
  const rating = r.rating ?? 0
  const cnt = r.rating_count || 0
  const cntTxt = cnt >= 1000 ? `${(cnt / 1000).toFixed(1).replace('.0', '')}k` : cnt ? String(cnt) : ''
  return { rating: rating ? rating.toFixed(1) : '—', cnt: cntTxt }
}

function OpenBadge({ r }: { r: Restaurant }) {
  if (r.is_open === true) return <span className="text-forest font-bold">● Açık</span>
  if (r.is_open === false) return <span className="text-brand-danger font-bold">● Kapalı</span>
  return <span className="text-brand-muted">Bilinmiyor</span>
}

// ─── ArenaMatch — özellik odaklı yarıştırma ──────────────────────────────────
interface ArenaMatchProps {
  top: Restaurant
  bottom: Restaurant
  onPick: (r: Restaurant) => void
  animating: boolean
  roundName: string
  totalRounds: number
  currentRound: number
  matchIndex: number
  matchCount: number
  categoryLabel: string
  onQuit: () => void
}

function ArenaMatch(p: ArenaMatchProps) {
  return (
    <div className="fixed inset-0 bg-brand-dark no-select overflow-y-auto no-scrollbar map-grid">
      <div className="paper-grain" />
      <div className="relative z-[2] min-h-full flex flex-col px-4 pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+16px)]">
        {/* Üst şerit */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <button onClick={p.onQuit} className="text-brand-muted text-xs font-bold uppercase tracking-[0.12em]">← Saha</button>
          <div className="flex flex-col items-center">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-brand-cream">{p.roundName}</span>
            <div className="trail mt-1">
              {Array.from({ length: p.totalRounds }).map((_, i) => (
                <span key={i} className={`trail-dot ${i < p.currentRound ? 'done' : i === p.currentRound ? 'now' : ''}`} />
              ))}
            </div>
          </div>
          <span className="text-xs font-bold text-brand-muted tabular-nums">{p.matchIndex + 1}/{p.matchCount}</span>
        </div>
        <p className="text-center eyebrow mb-3">{p.categoryLabel} · hangisini yakalarsın?</p>

        <div className="flex-1 flex flex-col gap-3 relative">
          <ContenderCard r={p.top} n="01" onPick={() => !p.animating && p.onPick(p.top)} disabled={p.animating} />
          {/* VS damgası */}
          <div className="relative h-0 z-[5]">
            <span className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 stamp stamp-forest">VS</span>
          </div>
          <ContenderCard r={p.bottom} n="02" onPick={() => !p.animating && p.onPick(p.bottom)} disabled={p.animating} />
        </div>

        <p className="text-center text-[10px] font-bold uppercase tracking-[0.14em] text-brand-muted mt-4">Yakalamak istediğin karta dokun</p>
      </div>
    </div>
  )
}

function ContenderCard({ r, n, onPick, disabled }: { r: Restaurant; n: string; onPick: () => void; disabled: boolean }) {
  const { rating, cnt } = ratingText(r)
  const km = formatKm(r.distance_km)
  const products = (r.top3_products || []).slice(0, 3)
  return (
    <button onClick={onPick} disabled={disabled} className="field-card field-card-press text-left overflow-hidden w-full flex flex-col">
      <div className="relative h-[30vw] max-h-[150px] min-h-[110px] overflow-hidden" style={{ borderBottom: '1.5px solid rgb(var(--ink))' }}>
        <img src={r.image_url || PLACEHOLDER_IMG} alt={r.name} loading="eager" className="absolute inset-0 w-full h-full object-cover"
          onError={e => { (e.target as HTMLImageElement).src = PLACEHOLDER_IMG }} />
        <span className="absolute top-2.5 left-2.5 font-display font-extrabold text-[11px] tracking-[0.18em] px-2 py-1 rounded-md" style={{ background: 'rgb(var(--bg))', color: 'rgb(var(--fg))', border: '1.5px solid rgb(var(--ink))' }}>{n}</span>
        {r.cuisine && <span className="absolute top-2.5 right-2.5 text-[10px] font-bold uppercase tracking-[0.12em] px-2 py-1 rounded-md" style={{ background: 'rgb(var(--ink))', color: 'rgb(var(--bg))' }}>{r.cuisine}</span>}
      </div>
      <div className="p-3.5">
        <h3 className="font-display font-extrabold text-[20px] leading-tight text-brand-cream line-clamp-2">{r.name}</h3>
        {r.area && <p className="text-[11px] text-brand-muted mt-0.5">{r.area}{r.address ? ` · ${r.address.split(',')[0]}` : ''}</p>}
        <div className="grid grid-cols-2 gap-x-4 mt-2.5">
          <div className="stat-row"><span className="stat-k">Puan</span><span className="stat-v">★ {rating}{cnt && <span className="text-brand-muted font-semibold"> · {cnt}</span>}</span></div>
          <div className="stat-row"><span className="stat-k">Fiyat</span><span className="stat-v"><Price level={r.price_level} /></span></div>
          <div className="stat-row"><span className="stat-k">Mesafe</span><span className="stat-v">{km || '—'}</span></div>
          <div className="stat-row"><span className="stat-k">Şu an</span><span className="stat-v"><OpenBadge r={r} /></span></div>
        </div>
        {products.length > 0 && (
          <div className="flex gap-1.5 mt-2.5 flex-wrap">
            {products.map(pr => <span key={pr.name} className="badge-amber">{pr.emoji} {pr.name}</span>)}
          </div>
        )}
        {products.length === 0 && (r.tags?.length || 0) > 0 && (
          <div className="flex gap-1.5 mt-2.5 flex-wrap">
            {(r.tags || []).slice(0, 3).map(t => <span key={t} className="badge-amber">{t}</span>)}
          </div>
        )}
      </div>
    </button>
  )
}

// ─── ChampionScreen — YAKALANDI ──────────────────────────────────────────────
interface ChampionProps {
  champion: Restaurant
  runnerUp: Restaurant | null
  thirdPlace: Restaurant | null
  categoryLabel: string
  copied: boolean
  onCopy: () => void
  onChannel: (platform: string) => void
  onShare: () => void
  onRestart: () => void
  isGuest: boolean
}

function ChampionScreen(p: ChampionProps) {
  const c = p.champion
  const enc = (s: string) => encodeURIComponent(s)
  const img = c.image_url || PLACEHOLDER_IMG
  const { rating, cnt } = ratingText(c)
  const km = formatKm(c.distance_km)

  const channels = [
    { key: 'yemeksepeti', label: "Yemeksepeti'nde aç", tag: 'APP', color: '#FA0050', letters: 'YS', url: c.yemeksepeti_link || `https://www.yemeksepeti.com/search?q=${enc(c.name)}` },
    { key: 'getir',       label: "Getir'de aç",        tag: 'APP', color: '#5D3EBC', letters: 'G',  url: c.getir_link || 'https://getir.com' },
    { key: 'ubereats',    label: "Uber Eats'te aç",    tag: 'APP', color: '#142328', letters: 'UE', url: c.trendyol_link || `https://www.ubereats.com/tr/search?q=${enc(c.name)}` },
    ...(c.phone ? [{ key: 'phone', label: 'Telefonla sipariş', tag: 'KAPIDA ÖDEME', color: '#165C3A', letters: '☎', url: `tel:${c.phone.replace(/\s+/g, '')}` }] : []),
    { key: 'gmaps',       label: 'Google Maps’te gör', tag: 'YORUM · YOL', color: '#1A73E8', letters: '◉', url: c.google_maps_url || `https://www.google.com/maps/search/${enc(c.name + ' ' + (c.area || ''))}` },
  ]

  return (
    <div className="fixed inset-0 bg-brand-dark overflow-y-auto no-scrollbar map-grid">
      <div className="paper-grain" />
      <div className="relative z-[2] min-h-full flex flex-col px-4 pt-[calc(env(safe-area-inset-top)+14px)] pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <p className="text-center eyebrow">{p.categoryLabel} · avın sonucu</p>

        <div className="field-card overflow-hidden mt-3">
          <div className="relative h-[46vw] max-h-[240px] min-h-[160px] overflow-hidden" style={{ borderBottom: '1.5px solid rgb(var(--ink))' }}>
            <img src={img} alt={c.name} className="absolute inset-0 w-full h-full object-cover" onError={e => { (e.target as HTMLImageElement).src = PLACEHOLDER_IMG }} />
            <span className="absolute top-4 right-4 stamp animate-stamp text-[13px] px-3.5 py-1.5">Yakalandı</span>
          </div>
          <div className="p-4">
            <h1 className="font-display font-extrabold text-[1.9rem] leading-[0.98] tracking-[-0.01em] text-brand-cream">
              <span className="blaze-mark">{c.name}</span>
            </h1>
            <p className="text-[12px] text-brand-muted mt-1.5">{[c.cuisine, c.area].filter(Boolean).join(' · ')}</p>
            <div className="grid grid-cols-2 gap-x-4 mt-2">
              <div className="stat-row"><span className="stat-k">Puan</span><span className="stat-v">★ {rating}{cnt && <span className="text-brand-muted font-semibold"> · {cnt}</span>}</span></div>
              <div className="stat-row"><span className="stat-k">Fiyat</span><span className="stat-v"><Price level={c.price_level} /></span></div>
              <div className="stat-row"><span className="stat-k">Mesafe</span><span className="stat-v">{km || '—'}</span></div>
              <div className="stat-row"><span className="stat-k">Şu an</span><span className="stat-v"><OpenBadge r={c} /></span></div>
            </div>
            {(c.top3_products?.length || 0) > 0 && (
              <div className="flex gap-1.5 mt-2.5 flex-wrap">
                {c.top3_products!.slice(0, 3).map(pr => <span key={pr.name} className="badge-amber">{pr.emoji} {pr.name}</span>)}
              </div>
            )}
          </div>
        </div>

        {/* Sipariş kanalları */}
        <p className="eyebrow mt-5 mb-2">Şimdi ne yapıyoruz?</p>
        <div className="flex flex-col gap-2">
          {channels.map(ch => (
            <a key={ch.key} href={ch.url} target={ch.key === 'phone' ? undefined : '_blank'} rel="noopener noreferrer" onClick={() => p.onChannel(ch.key)}
              className="field-card-flat field-card-press flex items-center gap-3 px-3.5 py-3">
              <span className="w-[32px] h-[32px] rounded-lg flex items-center justify-center text-[11px] font-extrabold text-white shrink-0" style={{ background: ch.color }}>{ch.letters}</span>
              <span className="flex-1 text-[14px] font-bold text-brand-cream">{ch.label}</span>
              <span className="text-[9px] font-bold tracking-[0.12em] text-brand-muted">{ch.tag}</span>
            </a>
          ))}
        </div>

        <div className="flex gap-2.5 mt-3">
          <button onClick={p.onCopy} className="btn-ghost flex-1">{p.copied ? '✓ Kopyalandı' : '⧉ İsmi kopyala'}</button>
          <button onClick={p.onShare} className="btn-ghost flex-1">Paylaş</button>
        </div>

        {(p.runnerUp || p.thirdPlace) && (
          <>
            <p className="eyebrow mt-5 mb-2">Az kalsın yakalanıyordu</p>
            <div className="grid grid-cols-2 gap-2.5">
              {[p.runnerUp, p.thirdPlace].filter(Boolean).map((r, i) => (
                <div key={r!.id} className="field-card-flat p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-muted">{i + 2}. sırada</p>
                  <p className="text-brand-cream text-sm font-bold mt-1 truncate">{r!.name}</p>
                  <p className="text-brand-muted text-[11px] mt-0.5 truncate">{[r!.cuisine, formatKm(r!.distance_km)].filter(Boolean).join(' · ')}</p>
                </div>
              ))}
            </div>
          </>
        )}

        {p.isGuest && (
          <div className="field-card-flat mt-4 p-3.5 flex items-center gap-3">
            <div className="flex-1">
              <p className="text-brand-cream text-sm font-bold">Av günlüğünü kaydet</p>
              <p className="text-brand-muted text-xs mt-0.5">Yakaladıklarını ve damak profilini takip et</p>
            </div>
            <a href="/giris" className="chip chip-on">Giriş</a>
          </div>
        )}

        <button onClick={p.onRestart} className="btn-hunt mt-5">Yeni av</button>
        <button onClick={p.onRestart} className="mt-3 text-center text-[11px] font-bold uppercase tracking-[0.1em] text-brand-muted active:text-brand-cream">
          Sipariş veremedim → hak iadesiyle tekrar
        </button>
      </div>
    </div>
  )
}
