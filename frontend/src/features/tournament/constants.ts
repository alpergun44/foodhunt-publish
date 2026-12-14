/**
 * FoodHunt — Turnuva sabitleri ve yardımcıları
 */
import type { Restaurant } from '../../api'

import type { HuntCategory } from '../../api'

export const PLACEHOLDER_IMG = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#E8E1D3"/><g stroke="#CDC4B5" stroke-width="1"><path d="M0 60h400M0 120h400M0 180h400M0 240h400M60 0v300M120 0v300M180 0v300M240 0v300M300 0v300M360 0v300"/></g><text x="200" y="168" text-anchor="middle" fill="#6E665C" font-size="44">&#127869;</text></svg>'
)

/** Av sahaları — /api/categories gelmezse yedek (backend/config/categories.js ile aynı sıra) */
export const FALLBACK_CATEGORIES: HuntCategory[] = [
  { id: 'kahvalti',     label: 'Kahvaltı & Brunch',   short: 'Kahvaltı', emoji: '🍳', tagline: 'Serpme, menemen, brunch tabağı',     hours: [6, 14],  all: false },
  { id: 'sokak',        label: 'Sokak Lezzetleri',    short: 'Sokak',    emoji: '🌯', tagline: 'Döner, tost, kumpir, kokoreç',        hours: null,     all: false },
  { id: 'kebap',        label: 'Kebap & Ocakbaşı',    short: 'Kebap',    emoji: '🔥', tagline: 'Adana, beyti, ocakbaşı, et',          hours: null,     all: false },
  { id: 'burger_pizza', label: 'Burger & Pizza',      short: 'Burger',   emoji: '🍔', tagline: 'Smash burger, napoliten, cheat meal', hours: null,     all: false },
  { id: 'balik',        label: 'Balık & Meyhane',     short: 'Balık',    emoji: '🐟', tagline: 'Boğaz kenarı, meze, rakı-balık',      hours: null,     all: false },
  { id: 'dunya',        label: 'Dünya Mutfağı',       short: 'Dünya',    emoji: '🌍', tagline: 'Suşi, ramen, İtalyan, Meksika',       hours: null,     all: false },
  { id: 'ev_yemegi',    label: 'Ev Yemeği & Lokanta', short: 'Lokanta',  emoji: '🍲', tagline: 'Esnaf lokantası, sulu yemek',         hours: null,     all: false },
  { id: 'tatli',        label: 'Tatlı & Pastane',     short: 'Tatlı',    emoji: '🍰', tagline: 'Baklava, künefe, dondurma, pasta',    hours: null,     all: false },
  { id: 'kahve',        label: 'Kahve & Kafe',        short: 'Kahve',    emoji: '☕', tagline: 'Üçüncü dalga, çay bahçesi',           hours: null,     all: false },
  { id: 'saglikli',     label: 'Sağlıklı & Vegan',    short: 'Sağlıklı', emoji: '🥗', tagline: 'Bowl, salata, vegan',                 hours: null,     all: false },
  { id: 'gece',         label: 'Gece Avı',            short: 'Gece',     emoji: '🌙', tagline: 'Geç saatte açık, paket getiren',      hours: [22, 5],  all: false },
  { id: 'hepsi',        label: 'Serbest Av',          short: 'Hepsi',    emoji: '🎯', tagline: 'Kategori yok, her şey masada',        hours: null,     all: true },
]

/** Saate göre önerilen av sahası */
export function suggestedCategory(cats: HuntCategory[], hour = new Date().getHours()): HuntCategory | null {
  for (const c of cats) {
    if (!c.hours) continue
    const [a, b] = c.hours
    const inRange = a <= b ? (hour >= a && hour < b) : (hour >= a || hour < b)
    if (inRange) return c
  }
  return null
}

/** Mesafe metni */
export function formatKm(km?: number | null): string | null {
  if (km === null || km === undefined || Number.isNaN(km)) return null
  if (km < 1) return `${Math.max(50, Math.round(km * 1000 / 50) * 50)} m`
  return `${km.toFixed(km < 10 ? 1 : 0)} km`
}

export const MEAL_TYPES = [
  { id: 'all',       label: 'Hepsi',          emoji: '🍽' },
  { id: 'protein',   label: 'Protein',        emoji: '🥩' },
  { id: 'cheat',     label: 'Cheat Meal',     emoji: '🍔' },
  { id: 'healthy',   label: 'Sağlıklı',       emoji: '🥗' },
  { id: 'quick',     label: 'Hızlı Atıştırma', emoji: '⚡' },
  { id: 'dessert',   label: 'Tatlı',          emoji: '🍰' },
  { id: 'breakfast', label: 'Kahvaltı',       emoji: '🥐' },
  { id: 'seafood',   label: 'Deniz Ürünü',    emoji: '🐟' },
] as const

export const PLATFORM_LINKS = [
  { key: 'yemeksepeti', label: "Yemeksepeti'de Sipariş Ver", url: 'https://www.yemeksepeti.com' },
  { key: 'getir',       label: "Getir'de Sipariş Ver",       url: 'https://getir.com' },
  { key: 'trendyol',    label: "Trendyol Go'da Sipariş Ver", url: 'https://www.trendyol.com/trendyol-go' },
] as const

/** Round name (Final / Yarı / Çeyrek / Son N) */
export function getRoundName(remaining: number, _total: number): string {
  if (remaining === 2) return 'Final'
  if (remaining === 4) return 'Yarı Final'
  if (remaining === 8) return 'Çeyrek Final'
  return `Son ${remaining}`
}

/** Restoran dizisini 2'li eşleştirmelere böl */
export function createPairs(arr: Restaurant[]): Restaurant[][] {
  const pairs: Restaurant[][] = []
  for (let i = 0; i < arr.length; i += 2) {
    if (i + 1 < arr.length) pairs.push([arr[i], arr[i + 1]])
  }
  return pairs
}
