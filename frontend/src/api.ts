// ─── FoodHunt API Client v2.2 (Unified) ─────────────────────────────────────
// Works with both Vite dev proxy (/api) and production backend.
// Supports: public API, user auth (JWT), admin auth (legacy token), analytics.

import type { HuntPlace } from './features/hunt/types';

const BASE = '/api';

// ─── Safe Storage Helper (incognito/private mode safe) ──────────────────────
const memoryStore: Record<string, string> = {};

export function safeStorage(type: 'local' | 'session'): Storage | null {
  try {
    const s = type === 'local' ? localStorage : sessionStorage;
    s.setItem('__test', '1');
    s.removeItem('__test');
    return s;
  } catch {
    return null;
  }
}

export function safeGetItem(type: 'local' | 'session', key: string): string | null {
  const s = safeStorage(type);
  if (s) return s.getItem(key);
  return memoryStore[key] ?? null;
}

export function safeSetItem(type: 'local' | 'session', key: string, value: string): void {
  const s = safeStorage(type);
  if (s) s.setItem(key, value);
  else memoryStore[key] = value;
}

export function safeRemoveItem(type: 'local' | 'session', key: string): void {
  const s = safeStorage(type);
  if (s) s.removeItem(key);
  else delete memoryStore[key];
}

// ─── Session + Analytics ────────────────────────────────────────────────────
function getSessionId(): string {
  let sid = safeGetItem('session', 'fh_sid');
  if (!sid) {
    sid = crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    safeSetItem('session', 'fh_sid', sid);
  }
  return sid;
}

function ga4(name: string, params: Record<string, unknown> = {}) {
  try {
    (window as any).gtag?.('event', name, params);
  } catch (e) {
    if (import.meta.env.DEV) console.warn('[GA4]', e);
  }
}

// ─── Types ──────────────────────────────────────────────────────────────────
export interface CompetitionSlot {
  slot: string;
  start: string;
  end: string;
}

export interface AvailableHours {
  open: string;
  close: string;
  days: number[];
}

export interface Restaurant {
  id: number;
  name: string;
  cuisine?: string;
  area?: string;
  rating?: number;
  price_level?: number;
  calories_min?: number;
  calories_max?: number;
  image_url?: string;
  description?: string;
  yemeksepeti_link?: string;
  getir_link?: string;
  trendyol_link?: string;
  is_active?: number; // 0 or 1
  address?: string;
  lat?: number;
  lng?: number;
  tags?: string[];
  google_place_id?: string;
  google_maps_url?: string;
  website?: string;
  rating_count?: number;
  is_open?: boolean | null;
  source?: string;
  competition_slots?: CompetitionSlot[];
  available_hours?: AvailableHours;
  district?: string;
  il?: string;
  ilce?: string;
  mahalle?: string;
  top3_products?: { name: string; emoji: string }[];
  distance_km?: number | null;
  category_ids?: string[];
  business_status?: string;
  phone?: string;
  stale?: boolean;
}

export interface HuntCategory {
  id: string;
  label: string;
  short: string;
  emoji: string;
  tagline: string;
  hours: [number, number] | null;
  all: boolean;
  count?: number;
}

export interface TournamentSlot {
  slot: string;
  start: string;
  end: string;
  icon: string;
  is_active: boolean;
  starts_in_ms: number;
  starts_in_minutes: number;
}

export interface District {
  name: string;
  count: number;
  is_active: boolean;
}

export interface Region {
  id: number;
  il: string;
  ilce: string;
  lat: number;
  lng: number;
  is_active: boolean;
  mahalleler: string[];
  created_at?: string;
  updated_at?: string;
}

export interface PublicRegion {
  il: string;
  ilce: string;
  mahalleler: string[];
  lat: number;
  lng: number;
}

export interface Tournament {
  id: number;
  title: string;
  description: string;
  slot_start: string;
  slot_end: string;
  cuisine_filter: string;
  area_filter: string;
  created_at: string;
}

export interface InspirationCard {
  id: number;
  text: string;
  emoji: string;
  category?: string;
}

export interface AdminStats {
  total: number;
  active: number;
  areas: number;
  users: number;
  todayEvents: number;
  totalEvents: number;
  completions: number;
  deeplinks: number;
  topCuisines: { cuisine: string; n: number }[];
  topAreas: { area: string; n: number }[];
  topWinners: { restaurant_id: number; wins: number; name: string }[];
  recentEvents: { event_type: string; created_at: string; area?: string; game_type?: string }[];
  dailyTrend: { date: string; count: number }[];
}

export interface SocialStats {
  todayGames: number;
  totalGames: number;
  totalRestaurants: number;
}

export interface NearbyResult {
  restaurants: Restaurant[];
  meta: {
    total: number;
    returned: number;
    google_count: number;
    seed_count: number;
    location: { lat: number; lng: number };
    radius: number;
    area_detected: string | null;
  };
}

export interface NearbyArea {
  area: string;
  count: number;
  distance: number | null;
}

// ─── Av (hunt) ──────────────────────────────────────────────────────────────
export type HuntRow = HuntPlace & { verified: boolean; area: string };

export interface HuntResult {
  restaurants: HuntRow[];
  meta: { source: 'google' | 'seed'; ilce: string | null; open_count: number; budget_exhausted: boolean };
}

export class OutOfAreaError extends Error {
  readonly code = 'OUT_OF_AREA';
  constructor(message: string) {
    super(message || 'Şimdilik yalnızca İstanbul Anadolu yakasındayız.');
    this.name = 'OutOfAreaError';
  }
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function toHuntPlace(r: Record<string, unknown>, source: 'google' | 'seed'): HuntRow {
  return {
    id: String(r.id),
    name: str(r.name),
    cuisine: str(r.cuisine),
    rating: num(r.rating),
    rating_count: num(r.rating_count),
    score: num(r.score),
    distance_km: numOrNull(r.distance_km),
    image_url: str(r.image_url),
    photo_attribution: str(r.photo_attribution),
    phone: str(r.phone),
    address: str(r.address),
    lat: numOrNull(r.lat),
    lng: numOrNull(r.lng),
    google_place_id: str(r.google_place_id) || undefined,
    source,
    verified: source === 'seed' && r.verified === true,
    area: str(r.area) || str(r.ilce),
  };
}

// ─── Analytics alanları ─────────────────────────────────────────────────────
// POST /api/events'in üst seviyede sakladığı alanlar (backend/routes/public.js ile aynı liste).
const EVENT_TOP_FIELDS = new Set([
  'area', 'cuisine', 'game_type', 'duration_s', 'winner_id', 'loser_id', 'round', 'match_index', 'meal_type', 'mode', 'total_count',
]);
const COORD_KEY = /^(lat|lng|lon|latitude|longitude|coords?)$/i;

function stripCoordKeys(v: unknown, depth = 0): unknown {
  if (Array.isArray(v)) return depth > 4 ? [] : v.map(x => stripCoordKeys(x, depth + 1));
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    if (depth > 4) return out;
    for (const [k, val] of Object.entries(v)) if (!COORD_KEY.test(k)) out[k] = stripCoordKeys(val, depth + 1);
    return out;
  }
  return v;
}

export function splitEventFields(fields: Record<string, unknown>): { top: Record<string, unknown>; extra: Record<string, unknown> } {
  const clean = stripCoordKeys(fields) as Record<string, unknown>;
  const top: Record<string, unknown> = {};
  const given = clean.extra && typeof clean.extra === 'object' && !Array.isArray(clean.extra) ? clean.extra as Record<string, unknown> : {};
  const extra: Record<string, unknown> = { ...given };
  for (const [k, v] of Object.entries(clean)) {
    if (k === 'extra') continue;
    if (EVENT_TOP_FIELDS.has(k)) top[k] = v;
    else extra[k] = v;
  }
  return { top, extra };
}

// ─── Safe Fetch Helper ──────────────────────────────────────────────────────
async function safeFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 401) {
    // Clear both user and admin tokens on 401
    safeRemoveItem('local', 'fh_admin_token');
    safeRemoveItem('local', 'foodhunt_token');
    safeRemoveItem('local', 'foodhunt_user');
    throw new Error('Unauthorized — session expired');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const error = new Error(data.error?.message || data.error || `HTTP ${res.status}`);
    (error as any).status = res.status;
    (error as any).code = data.error?.code;
    throw error;
  }
  return res.json();
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

// ─── Public API ─────────────────────────────────────────────────────────────
export const api = {
  getCatalog: (area?: string, cuisine?: string, limit = 16, signal?: AbortSignal, mealType?: string, opts?: { category?: string; lat?: number; lng?: number; radiusKm?: number }): Promise<Restaurant[]> => {
    const p = new URLSearchParams();
    if (area) p.set('area', area);
    if (cuisine) p.set('cuisine', cuisine);
    if (mealType && mealType !== 'all') p.set('meal_type', mealType);
    if (opts?.category && opts.category !== 'hepsi') p.set('category', opts.category);
    if (typeof opts?.lat === 'number' && typeof opts?.lng === 'number') { p.set('lat', String(opts.lat)); p.set('lng', String(opts.lng)); }
    if (opts?.radiusKm) p.set('radius', String(opts.radiusKm));
    p.set('limit', String(limit));
    return safeFetch(`${BASE}/catalog?${p}`, { signal });
  },

  getCategories: (area?: string): Promise<HuntCategory[]> =>
    safeFetch(`${BASE}/categories${area ? `?area=${encodeURIComponent(area)}` : ''}`),

  getAreas: (): Promise<{ area: string; count: number }[]> =>
    safeFetch(`${BASE}/areas`),

  getCuisines: (area?: string): Promise<{ cuisine: string; count: number }[]> =>
    safeFetch(`${BASE}/cuisines${area ? `?area=${encodeURIComponent(area)}` : ''}`),

  getInspiration: (): Promise<InspirationCard> =>
    safeFetch(`${BASE}/inspiration`),

  getRestaurant: (id: number): Promise<Restaurant> =>
    safeFetch(`${BASE}/restaurants/${id}`),

  getSocialStats: (): Promise<SocialStats> =>
    safeFetch(`${BASE}/stats/social`),

  // Sunucunun tanıdığı alanlar üst seviyede; diğer her şey extra:{} içinde (yoksa sunucu atar).
  // Koordinat anahtarları hiçbir yere gönderilmez.
  trackEvent: (event_type: string, fields?: Record<string, unknown>) => {
    const { top, extra } = splitEventFields(fields || {});
    const params = Object.keys(extra).length ? { ...top, ...extra } : top;
    ga4(event_type, params);
    return fetch(`${BASE}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type, session_id: getSessionId(), ...top, ...(Object.keys(extra).length ? { extra } : {}) }),
    }).catch(() => {});
  },

  // ─── Nearby / Location-based ──────────────────────────────────────────────
  getNearby: (lat: number, lng: number, radius = 2000, limit = 16, cuisine?: string, mealType?: string, category?: string): Promise<NearbyResult> => {
    const p = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radius: String(radius),
      limit: String(limit),
    });
    if (cuisine) p.set('cuisine', cuisine);
    if (mealType && mealType !== 'all') p.set('meal_type', mealType);
    if (category && category !== 'hepsi') p.set('category', category);
    return safeFetch(`${BASE}/nearby?${p}`);
  },

  getNearbyAreas: (lat?: number, lng?: number): Promise<NearbyArea[]> => {
    const p = new URLSearchParams();
    if (lat !== undefined && lng !== undefined) {
      p.set('lat', String(lat));
      p.set('lng', String(lng));
    }
    return safeFetch(`${BASE}/nearby/areas?${p}`);
  },

  // Av: Anadolu yakası kapılı /api/nearby → HuntPlace. 422 OUT_OF_AREA → OutOfAreaError.
  getHunt: async (lat: number, lng: number, opts: { radius?: number; limit?: number; category?: string } = {}): Promise<HuntResult> => {
    const p = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radius: String(opts.radius ?? 2000),
      limit: String(opts.limit ?? 32),
    });
    if (opts.category && opts.category !== 'hepsi') p.set('category', opts.category);
    const res = await fetch(`${BASE}/nearby?${p}`);
    const data = await res.json().catch(() => ({}));
    if (res.status === 422 && data?.error === 'OUT_OF_AREA') throw new OutOfAreaError(String(data.message || ''));
    if (!res.ok) {
      const error = new Error(`HTTP ${res.status}`);
      (error as any).status = res.status;
      throw error;
    }
    const source: 'google' | 'seed' = data?.meta?.source === 'google' ? 'google' : 'seed';
    const rows: unknown[] = Array.isArray(data?.restaurants) ? data.restaurants : [];
    return {
      restaurants: rows.map(r => toHuntPlace(r as Record<string, unknown>, source)),
      meta: {
        source,
        ilce: typeof data?.meta?.ilce === 'string' ? data.meta.ilce : null,
        open_count: Number(data?.meta?.open_count) || 0,
        budget_exhausted: Boolean(data?.meta?.budget_exhausted),
      },
    };
  },

  getRegions: (): Promise<PublicRegion[]> =>
    safeFetch(`${BASE}/regions`),

  getScheduledTournaments: (): Promise<TournamentSlot[]> =>
    safeFetch(`${BASE}/tournaments/scheduled`),

  getActiveRestaurants: (time: string): Promise<{ restaurants: Restaurant[]; meta: any }> =>
    safeFetch(`${BASE}/restaurants/active?time=${encodeURIComponent(time)}`),
};

// ─── User API (requires JWT from user login) ────────────────────────────────
export const userApi = {
  getFavorites: (token: string): Promise<Restaurant[]> =>
    safeFetch(`${BASE}/user/favorites`, { headers: authHeaders(token) }),

  addFavorite: (token: string, restaurantId: number): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/user/favorites`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ restaurant_id: restaurantId }),
    }),

  removeFavorite: (token: string, restaurantId: number): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/user/favorites/${restaurantId}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),

  getHistory: (token: string, limit = 20): Promise<any[]> =>
    safeFetch(`${BASE}/user/history?limit=${limit}`, { headers: authHeaders(token) }),

  saveHistory: (token: string, data: Record<string, any>): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/user/history`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(data),
    }),

  getRecommendation: (token: string, area?: string): Promise<{ restaurant: Restaurant }> =>
    safeFetch(`${BASE}/user/recommend${area ? `?area=${encodeURIComponent(area)}` : ''}`, {
      headers: authHeaders(token),
    }),
};

// ─── Auth API ───────────────────────────────────────────────────────────────
export const authApi = {
  register: (email: string, password: string, name: string): Promise<{ token: string; user: any }> =>
    safeFetch(`${BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    }),

  login: (email: string, password: string): Promise<{ token: string; user: any }> =>
    safeFetch(`${BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),

  getProfile: (token: string): Promise<any> =>
    safeFetch(`${BASE}/auth/me`, { headers: authHeaders(token) }),

  updatePreferences: (token: string, prefs: Record<string, any>): Promise<any> =>
    safeFetch(`${BASE}/auth/me/preferences`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(prefs),
    }),

  // Social login
  googleLogin: (credential: string): Promise<{ token: string; user: any }> =>
    safeFetch(`${BASE}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    }),

  appleLogin: (id_token: string, user?: any): Promise<{ token: string; user: any }> =>
    safeFetch(`${BASE}/auth/apple`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_token, user }),
    }),

  // Firebase Auth — exchange Firebase ID token for FoodHunt JWT
  firebaseLogin: (firebaseToken: string): Promise<{ token: string; user: any }> =>
    safeFetch(`${BASE}/auth/firebase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firebaseToken }),
    }),

  // Firebase Auth status check
  firebaseStatus: (): Promise<{ available: boolean; providers: string[] }> =>
    safeFetch(`${BASE}/auth/firebase/status`),

  // Points
  getPoints: (token: string): Promise<{ total_points: number; history: any[] }> =>
    safeFetch(`${BASE}/auth/points`, { headers: authHeaders(token) }),

  trackDeeplinkOrder: (token: string, data: { restaurant_id: number; platform: string; tracking_id?: string }): Promise<any> =>
    safeFetch(`${BASE}/auth/points/deeplink`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(data),
    }),

  trackTournamentComplete: (token: string, data: { champion_id: number; tournament_type?: string }): Promise<any> =>
    safeFetch(`${BASE}/auth/points/tournament`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(data),
    }),

  getLeaderboard: (): Promise<{ rank: number; name: string; points: number; avatar_url: string | null }[]> =>
    safeFetch(`${BASE}/auth/leaderboard`),
};

// ─── Admin API (requires admin token from legacy login) ─────────────────────
export const adminApi = {
  login: async (password: string): Promise<{ token: string }> =>
    safeFetch(`${BASE}/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    }),

  getRestaurants: async (token: string, page = 1, limit = 50): Promise<Restaurant[]> => {
    const data = await safeFetch<any>(`${BASE}/admin/restaurants?page=${page}&limit=${limit}`, { headers: authHeaders(token) });
    // Support both paginated response and legacy array response
    return Array.isArray(data) ? data : data.restaurants;
  },

  getStats: (token: string): Promise<AdminStats> =>
    safeFetch(`${BASE}/admin/stats`, { headers: authHeaders(token) }),

  createRestaurant: (token: string, data: Partial<Restaurant>): Promise<Restaurant> =>
    safeFetch(`${BASE}/admin/restaurants`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(data),
    }),

  updateRestaurant: (token: string, id: number, data: Partial<Restaurant>): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/admin/restaurants/${id}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(data),
    }),

  deleteRestaurant: (token: string, id: number): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/admin/restaurants/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),

  bulkImport: (token: string, restaurants: Partial<Restaurant>[]): Promise<{ imported: number }> =>
    safeFetch(`${BASE}/admin/restaurants/bulk`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ restaurants }),
    }),

  uploadImage: async (token: string, file: File): Promise<string> => {
    const fd = new FormData();
    fd.append('image', file);
    const res = await fetch(`${BASE}/admin/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
    const data = await res.json();
    return data.url;
  },

  getCards: (token: string): Promise<InspirationCard[]> =>
    safeFetch(`${BASE}/admin/cards`, { headers: authHeaders(token) }),

  createCard: (token: string, data: { text: string; emoji: string; category: string }): Promise<InspirationCard> =>
    safeFetch(`${BASE}/admin/cards`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(data),
    }),

  deleteCard: (token: string, id: number): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/admin/cards/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),

  getExportUrl: (type: 'events' | 'restaurants', format: 'json' | 'csv' = 'json'): string =>
    `${BASE}/admin/${type}/export?format=${format}`,

  searchByLocation: (token: string, lat: number, lng: number, radius = 2000): Promise<{ results: Restaurant[] }> =>
    safeFetch(`${BASE}/admin/restaurants/search-location`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ lat, lng, radius }),
    }),

  searchByQuery: (token: string, query: string): Promise<{ results: Restaurant[] }> =>
    safeFetch(`${BASE}/admin/restaurants/search-location`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ query }),
    }),

  // Export
  exportRestaurants: (token: string, format: 'json' | 'csv' = 'json'): Promise<any> =>
    safeFetch(`${BASE}/admin/restaurants/export?format=${format}`, { headers: authHeaders(token) }),

  exportEvents: (token: string, format: 'json' | 'csv' = 'json'): Promise<any> =>
    safeFetch(`${BASE}/admin/events/export?format=${format}`, { headers: authHeaders(token) }),

  // Users
  getUsers: (token: string): Promise<any[]> =>
    safeFetch(`${BASE}/admin/users`, { headers: authHeaders(token) }),

  deleteUser: (token: string, id: string): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/admin/users/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),

  // Districts (legacy)
  getDistricts: (token: string): Promise<District[]> =>
    safeFetch(`${BASE}/admin/districts`, { headers: authHeaders(token) }),

  createDistrict: (token: string, name: string): Promise<District> =>
    safeFetch(`${BASE}/admin/districts`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ name, is_active: true }),
    }),

  toggleDistrict: (token: string, name: string, is_active: boolean): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/admin/districts/${encodeURIComponent(name)}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify({ is_active }),
    }),

  // Regions (İl → İlçe → Mahalle)
  getRegions: (token: string): Promise<Region[]> =>
    safeFetch(`${BASE}/admin/regions`, { headers: authHeaders(token) }),

  toggleRegion: (token: string, ilce: string, is_active: boolean): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/admin/regions/${encodeURIComponent(ilce)}/toggle`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify({ is_active }),
    }),

  updateMahalleler: (token: string, ilce: string, mahalleler: string[]): Promise<{ ok: boolean }> =>
    safeFetch(`${BASE}/admin/regions/${encodeURIComponent(ilce)}/mahalleler`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify({ mahalleler }),
    }),

  // Tournaments
  getTournaments: (token: string): Promise<Tournament[]> =>
    safeFetch(`${BASE}/admin/tournaments`, { headers: authHeaders(token) }),

  createTournament: (token: string, data: Omit<Tournament, 'id' | 'created_at'>): Promise<Tournament> =>
    safeFetch(`${BASE}/admin/tournaments`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(data),
    }),
};
