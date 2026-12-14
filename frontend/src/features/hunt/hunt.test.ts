import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, OutOfAreaError, toHuntPlace } from '../../api'
import { categoryVisual } from './categoryVisual'
import { formatKm, formatRating, safeImageUrl } from './components/PlaceCard'
import { directionsUrl, telUrl } from './screens/Winner'
import { accusativeCount, tileSub, tournamentCta } from './screens/Liked'
import { sizeLabel } from './screens/Bracket'
import { usableFix } from './Hunt'
import { openTail, sizeNote } from './screens/Ground'
import { ANATOLIAN_DISTRICTS } from './components/DistrictPicker'
import type { HuntPlace } from './types'

const place = (over: Partial<HuntPlace> = {}): HuntPlace => ({
  id: '1', name: 'Moda Ocakbaşı', cuisine: 'Kebap', rating: 4.6, rating_count: 812, score: 4.5,
  distance_km: 1.2, image_url: '', photo_attribution: '', phone: '', address: 'Moda, Kadıköy',
  lat: 40.98, lng: 29.03, source: 'google', ...over,
})

afterEach(() => { vi.unstubAllGlobals() })

describe('getHunt', () => {
  it('maps rows to HuntPlace with string id and meta.source', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      restaurants: [
        { id: 17, name: 'A', cuisine: 'Kebap', rating: 4.2, rating_count: 90, score: 4.1, distance_km: null,
          image_url: '/x.jpg', address: '', area: 'Kadıköy', verified: true },
      ],
      meta: { source: 'seed', ilce: 'Kadıköy', open_count: 1, budget_exhausted: false },
    }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const out = await api.getHunt(40.98, 29.03, { radius: 2000, limit: 32, category: 'kebap' })
    const url = String(fetchMock.mock.calls[0][0])
    expect(url).toContain('/api/nearby?')
    expect(url).toContain('limit=32')
    expect(url).toContain('category=kebap')
    expect(out.meta.ilce).toBe('Kadıköy')
    expect(out.restaurants[0]).toMatchObject({
      id: '17', source: 'seed', lat: null, lng: null, distance_km: null, phone: '', photo_attribution: '', verified: true, area: 'Kadıköy',
    })
  })

  it('omits category "hepsi"', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ restaurants: [], meta: { source: 'google', ilce: null, open_count: 0, budget_exhausted: false } })))
    vi.stubGlobal('fetch', fetchMock)
    await api.getHunt(40.98, 29.03, { category: 'hepsi' })
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('category=')
  })

  it('throws OutOfAreaError with the server message on 422', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: 'OUT_OF_AREA', message: 'Şimdilik yalnızca İstanbul Anadolu yakasındayız.',
    }), { status: 422 })))
    const err = await api.getHunt(41.0, 28.97, {}).catch(e => e)
    expect(err).toBeInstanceOf(OutOfAreaError)
    expect(err.message).toBe('Şimdilik yalnızca İstanbul Anadolu yakasındayız.')
  })

  it('toHuntPlace keeps string Google ids (g:<place_id>)', () => {
    const p = toHuntPlace({ id: 'g:ChIJa', google_place_id: 'ChIJa', name: 'A' }, 'google')
    expect(p.id).toBe('g:ChIJa')
    expect(p.google_place_id).toBe('ChIJa')
  })

  it('toHuntPlace tolerates junk', () => {
    const p = toHuntPlace({ id: 5, name: 'X', lat: 'a', rating: undefined }, 'google')
    expect(p).toMatchObject({ id: '5', lat: null, rating: 0, rating_count: 0, cuisine: '', source: 'google', verified: false })
  })
})

describe('display helpers', () => {
  it('formats km Turkish style', () => {
    expect(formatKm(1.234)).toBe('1,2 km')
    expect(formatKm(0.9)).toBe('900 m')
    expect(formatKm(0.0)).toBe('0 m')
    expect(formatKm(12.6)).toBe('13 km')
    expect(formatKm(null)).toBe('')
  })

  it('formats rating', () => {
    expect(formatRating(4.6, 812)).toBe('★ 4,6 (812)')
    expect(formatRating(4, 1200)).toBe('★ 4,0 (1.200)')
    expect(formatRating(0, 0)).toBe('')
  })

  it('accepts only same-origin or https images', () => {
    expect(safeImageUrl('/api/places/photo/places%2Fa%2Fphotos%2Fb')).toBe('/api/places/photo/places%2Fa%2Fphotos%2Fb')
    expect(safeImageUrl('https://images.example.com/a.jpg')).toBe('https://images.example.com/a.jpg')
    expect(safeImageUrl('javascript:alert(1)')).toBe('')
    expect(safeImageUrl('//evil.com/a.jpg')).toBe('')
    expect(safeImageUrl('http://x.com/a.jpg')).toBe('')
  })

  it('suffixes counts correctly', () => {
    expect(accusativeCount(4)).toBe("4'ünü")
    expect(accusativeCount(5)).toBe("5'ini")
    expect(accusativeCount(6)).toBe("6'sını")
    expect(accusativeCount(7)).toBe("7'sini")
    expect(accusativeCount(9)).toBe("9'unu")
    expect(accusativeCount(10)).toBe("10'unu")
    expect(accusativeCount(20)).toBe("20'sini")
    expect(accusativeCount(32)).toBe("32'sini")
    expect(sizeLabel(4)).toBe("4'lü")
    expect(sizeLabel(8)).toBe("8'li")
    expect(sizeLabel(16)).toBe("16'lı")
    expect(sizeLabel(32)).toBe("32'li")
  })

  it('tournament CTA never promises more entrants than the bracket takes', () => {
    expect(tournamentCta(8)).toEqual({ size: 8, label: "Bu 8'ini turnuvaya sok", sub: null })
    expect(tournamentCta(4)).toEqual({ size: 4, label: "Bu 4'ünü turnuvaya sok", sub: null })
    expect(tournamentCta(6)).toEqual({ size: 4, label: "4'lü turnuva başlat", sub: '6 beğeniden puanı en yüksek 4 mekan yarışır' })
    expect(tournamentCta(20)).toEqual({ size: 16, label: "16'lı turnuva başlat", sub: '20 beğeniden puanı en yüksek 16 mekan yarışır' })
    expect(tournamentCta(3)).toBeNull()
  })

  it('notes when fewer places than the chosen bracket are open', () => {
    expect(sizeNote('b32', 30)).toBe("30 açık mekan · 16'lı oynanır")
    expect(sizeNote('b16', 10)).toBe("10 açık mekan · 8'li oynanır")
    expect(sizeNote('b16', 5)).toBe("5 açık mekan · 4'lü oynanır")
    expect(sizeNote('b32', 32)).toBeNull()
    expect(sizeNote('b16', 40)).toBeNull()
    expect(sizeNote('b16', 3)).toBeNull()
    expect(sizeNote('swipe', 7)).toBeNull()
  })

  it('seed mode never claims "açık"', () => {
    expect(sizeNote('b32', 30, 'seed')).toBe("30 mekan · 16'lı oynanır")
    expect(sizeNote('b16', 10, 'seed')).toBe("10 mekan · 8'li oynanır")
    expect(sizeNote('b32', 30, 'google')).toBe("30 açık mekan · 16'lı oynanır")
    expect(openTail('seed')).toBeNull()
    expect(openTail('google')).toBe('açık')
    expect(tileSub(place({ source: 'seed', distance_km: 1.2 }))).toBe('1,2 km')
    expect(tileSub(place({ source: 'seed', distance_km: null }))).toBe('')
    expect(tileSub(place({ source: 'google', distance_km: 1.2 }))).toBe('1,2 km · açık')
  })

  it('categoryVisual is deterministic and has a word', () => {
    const a = categoryVisual('Kebap')
    expect(a).toEqual(categoryVisual('Kebap'))
    expect(a.word).toBe('Kebap')
    expect(a.background).toContain('gradient')
    expect(categoryVisual('').word).toBe('Restoran')
  })
})

describe('winner links', () => {
  it('uses lat,lng and google place id when present', () => {
    const url = directionsUrl(place({ google_place_id: 'ChIJabc' }))
    expect(url).toBe('https://www.google.com/maps/dir/?api=1&destination=40.98%2C29.03&destination_place_id=ChIJabc')
  })

  it('falls back to a name + address search when coordinates are missing', () => {
    const url = directionsUrl(place({ lat: null, lng: null, source: 'seed' }))
    expect(url).toBe('https://www.google.com/maps/search/?api=1&query=Moda%20Ocakba%C5%9F%C4%B1%20Moda%2C%20Kad%C4%B1k%C3%B6y%20%C4%B0stanbul')
  })

  it('adds area and İstanbul to a name-only search', () => {
    const url = directionsUrl({ ...place({ name: 'Çiya Sofrası', address: '', lat: null, lng: null, source: 'seed' }), area: 'Kadıköy' })
    expect(decodeURIComponent(url.split('query=')[1])).toBe('Çiya Sofrası Kadıköy İstanbul')
    const url2 = directionsUrl({ ...place({ name: 'X', address: 'Bağdat Cd., Kadıköy/İstanbul', lat: null, lng: null }), area: 'Kadıköy' })
    expect(decodeURIComponent(url2.split('query=')[1])).toBe('X Bağdat Cd., Kadıköy/İstanbul')
  })

  it('sanitizes phone numbers', () => {
    expect(telUrl('+90 216 555 12 34')).toBe('tel:+902165551234')
    expect(telUrl('')).toBe('')
    expect(telUrl('abc')).toBe('')
  })
})

describe('location', () => {
  it('rejects the Istanbul default fallback and errors', () => {
    expect(usableFix({ position: { lat: 41.0082, lng: 28.9784, accuracy: 50000 }, error: null, permissionDenied: false })).toBeNull()
    expect(usableFix({ position: { lat: 40.98, lng: 29.03, accuracy: 30 }, error: 'x', permissionDenied: false })).toBeNull()
    expect(usableFix({ position: { lat: 40.98, lng: 29.03, accuracy: 30 }, error: null, permissionDenied: true })).toBeNull()
    expect(usableFix({ position: null, error: null, permissionDenied: false })).toBeNull()
    expect(usableFix({ position: { lat: 40.98, lng: 29.03, accuracy: 30 }, error: null, permissionDenied: false })).toEqual({ lat: 40.98, lng: 29.03 })
  })

  it('lists the 14 Anatolian districts', () => {
    expect(ANATOLIAN_DISTRICTS).toHaveLength(14)
    expect(ANATOLIAN_DISTRICTS[0]).toEqual({ name: 'Kadıköy', lat: 40.987, lng: 29.036 })
  })
})

describe('trackEvent payload', () => {
  it('puts custom fields inside extra, keeps known fields top-level, never sends coordinates', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}'))
    vi.stubGlobal('fetch', fetchMock)
    await api.trackEvent('game_complete', {
      mode: 'swipe', area: 'Kadıköy', total_count: 20, liked_count: 6, size: 16, winner_place_id: 'g1',
      lat: 40.98, lng: 29.03, extra: { latitude: 1, note: 'x' },
    })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body).toMatchObject({ event_type: 'game_complete', mode: 'swipe', area: 'Kadıköy', total_count: 20 })
    expect(body.extra).toEqual({ note: 'x', liked_count: 6, size: 16, winner_place_id: 'g1' })
    expect(JSON.stringify(body)).not.toMatch(/lat|lng|40\.98|29\.03/i)
    expect(body.liked_count).toBeUndefined()
  })
})

import { bracketStartEvent, bracketEndEvent, likedPickEvent } from './gameEvents'

describe('oyun olayları: bir oyun bir kez sayılır', () => {
  it('doğrudan turnuva kendi başlangıç ve bitişini sayar', () => {
    expect(bracketStartEvent('b16')).toBe('game_start')
    expect(bracketEndEvent('b32')).toBe('game_complete')
  })
  it('beğenilerle açılan turnuva kaydırma oyununun devamıdır', () => {
    expect(bracketStartEvent('liked')).toBeNull()
    expect(bracketEndEvent('liked')).toBe('winner_pick')
  })
  it('Beğendiklerin\'den seçim ikinci bir game_complete değildir', () => {
    expect(likedPickEvent).toBe('winner_pick')
  })
})
