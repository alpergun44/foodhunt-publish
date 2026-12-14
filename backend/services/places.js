/**
 * FoodHunt — Google Places API (New) servisi
 *
 * - searchNearby: anlık keşif (kullanıcı konumu etrafında)
 * - fetchPhoto:   foto proxy (API anahtarını gizler, cache başlığı ekler)
 *
 * Maliyet kuralları:
 *  - Field mask dar tutulur. `editorialSummary` gibi Enterprise+Atmosphere
 *    SKU'suna düşüren alanlar YOK.
 *  - Cache anahtarı ~1.1 km hücre (3 ondalık) + yarıçap + tip imzası; TTL 6 saat.
 *  - Nearby Search (New) istek başına en fazla 20 sonuç döner; pagination yok.
 *
 * Requires: GOOGLE_PLACES_API_KEY
 */
const logger = require('../utils/logger');
const { cellKey } = require('../utils/geo');
const { classify } = require('../config/categories');
const budget = require('./budget');

const API_KEY = process.env.GOOGLE_PLACES_API_KEY || '';
const NEARBY_URL = 'https://places.googleapis.com/v1/places:searchNearby';
const PHOTO_BASE = 'https://places.googleapis.com/v1';

const cache = new Map();
const CACHE_TTL = 6 * 60 * 60 * 1000; // 6 saat

const DEFAULT_TYPES = ['restaurant', 'cafe', 'meal_takeaway', 'meal_delivery'];

// Pro SKU'da kalan alanlar (photos dahil). Atmosphere/Enterprise alanları bilinçli olarak dışarıda.
const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.priceLevel',
  'places.types',
  'places.primaryType',
  'places.primaryTypeDisplayName',
  'places.photos',
  'places.businessStatus',
  'places.currentOpeningHours.openNow',
  'places.regularOpeningHours.periods',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.googleMapsUri',
].join(',');

function isConfigured() {
  return Boolean(API_KEY);
}

// Bayesian skor: az yorumlu yüksek puanlar, çok yorumlu iyi puanların önüne geçemez.
const PRIOR_M = 50;  // önsel yorum ağırlığı
const PRIOR_C = 4.0; // önsel ortalama puan

/** (v/(v+m))*R + (m/(v+m))*C ; puan veya yorum sayısı 0 ise 0 */
function rankScore(rating, count) {
  const R = Number(rating);
  const v = Number(count);
  if (!(R > 0) || !(v > 0)) return 0;
  return (v / (v + PRIOR_M)) * R + (PRIOR_M / (v + PRIOR_M)) * PRIOR_C;
}

/**
 * Nearby Search (New)
 * @param {number} lat
 * @param {number} lng
 * @param {number} radius  metre (maks 50000)
 * @param {number} maxResults  1..20
 * @param {object} opts { includedTypes?: string[], openNow?: boolean, raw?: boolean, clientId?: string }
 * @returns {Promise<Array>} FoodHunt şemasında restoranlar
 */
async function searchNearby(lat, lng, radius = 2000, maxResults = 20, opts = {}) {
  const rankPreference = opts.rankPreference === 'DISTANCE' ? 'DISTANCE' : 'POPULARITY';
  if (!API_KEY) {
    logger.warn('Google Places API key not configured — seed data only');
    return [];
  }

  const includedTypes = (opts.includedTypes && opts.includedTypes.length) ? opts.includedTypes.slice(0, 50) : DEFAULT_TYPES;
  const cacheKey = `${cellKey(lat, lng, 3)}|${radius}|${includedTypes.join(',')}|${opts.openNow ? 1 : 0}|${rankPreference}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL) {
    logger.debug('Places cache hit', { radius, rankPreference });
    return cached.data;
  }

  // Önbellek isabeti bedava; gerçek Google çağrısı istemci kotasına ve günlük kapağa tabi.
  if (opts.clientId !== undefined && !budget.takeClientNearby(opts.clientId)) {
    logger.warn('Places nearby per-client quota exhausted — skipping Google call');
    return [];
  }
  if (!budget.take('nearby')) {
    logger.warn('Places nearby daily budget exhausted — skipping Google call');
    return [];
  }

  const body = {
    includedTypes,
    maxResultCount: Math.max(1, Math.min(maxResults, 20)),
    locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: Math.min(radius, 50000) } },
    languageCode: 'tr',
    regionCode: 'TR',
    rankPreference,
  };

  try {
    const res = await fetch(NEARBY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': API_KEY, 'X-Goog-FieldMask': FIELD_MASK },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      logger.error('Google Places API error', { status: res.status, error: err });
      return [];
    }

    const data = await res.json();
    const places = data.places || [];
    const restaurants = places.map((p, i) => transformPlace(p, i));
    cache.set(cacheKey, { data: restaurants, ts: Date.now() });
    logger.info('Google Places fetched', { count: restaurants.length, cell: cellKey(lat, lng, 2), radius, types: includedTypes.length });
    return restaurants;
  } catch (err) {
    logger.error('Google Places fetch failed', { error: err.message });
    return [];
  }
}

const PAGE = 20;
const TOP_UP_BELOW = 16;

/**
 * POPULARITY çağrısı; ikinci (ücretli) DISTANCE çağrısı yalnızca want > 20 VE ilk çağrı
 * 16'dan az benzersiz mekan verdiyse (16'lı turnuva bile kurulamıyorsa). google_place_id ile tekilleştirir.
 * @param {number} want hedef benzersiz sonuç sayısı
 */
async function searchNearbyMany(lat, lng, radius, want, opts = {}) {
  const byId = new Map();
  const add = (list) => { for (const r of list) if (r.google_place_id && !byId.has(r.google_place_id)) byId.set(r.google_place_id, r); };
  add(await searchNearby(lat, lng, radius, 20, { ...opts, rankPreference: 'POPULARITY' }));
  if (want > PAGE && byId.size < TOP_UP_BELOW) add(await searchNearby(lat, lng, radius, PAGE, { ...opts, rankPreference: 'DISTANCE' }));
  return Array.from(byId.values());
}

const PRICE_MAP = {
  PRICE_LEVEL_FREE: 1,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

/** Google Places (New) sonucu → FoodHunt restoran şeması */
function transformPlace(place, index = 0) {
  const types = place.types || [];
  const cuisine = extractCuisine(types, place.primaryType, place.primaryTypeDisplayName?.text);
  const area = extractArea(place.formattedAddress || '');

  let imageUrl = '';
  let photoRef = '';
  let photoAttribution = '';
  if (place.photos?.length > 0) {
    photoRef = place.photos[0].name; // "places/XXX/photos/YYY"
    imageUrl = `/api/places/photo/${encodeURIComponent(photoRef)}`;
    photoAttribution = place.photos[0].authorAttributions?.[0]?.displayName || '';
  }

  const tags = types
    .filter(t => !['restaurant', 'food', 'point_of_interest', 'establishment', 'store'].includes(t))
    .slice(0, 10)
    .map(t => t.replace(/_/g, ' '));

  const doc = {
    // Kararlı ve benzersiz: aynı mekan her istekte aynı id; Date.now()+index çakışmaz.
    id: place.id ? `g:${place.id}` : `g:anon-${Date.now()}-${index}`,
    google_place_id: place.id,
    name: place.displayName?.text || 'Bilinmeyen Restoran',
    cuisine,
    area,
    rating: place.rating || 0,
    rating_count: place.userRatingCount || 0,
    price_level: PRICE_MAP[place.priceLevel] || 2,
    calories_min: estimateCalories(cuisine, 'min'),
    calories_max: estimateCalories(cuisine, 'max'),
    image_url: imageUrl,
    photo_ref: photoRef,
    photo_attribution: photoAttribution,
    score: rankScore(place.rating, place.userRatingCount),
    description: '',
    address: place.formattedAddress || '',
    phone: place.internationalPhoneNumber || '',
    lat: place.location?.latitude ?? null,
    lng: place.location?.longitude ?? null,
    google_maps_url: place.googleMapsUri || '',
    website: place.websiteUri || '',
    is_open: place.currentOpeningHours?.openNow ?? null,
    opening_periods: place.regularOpeningHours?.periods || null,
    business_status: place.businessStatus || 'OPERATIONAL',
    place_types: types,
    primary_type: place.primaryType || '',
    yemeksepeti_link: '',
    getir_link: '',
    trendyol_link: '',
    tags,
    is_active: place.businessStatus && place.businessStatus !== 'OPERATIONAL' ? 0 : 1,
    source: 'google_places',
    data_source: 'google',
    last_refreshed_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };
  doc.category_ids = classify(doc);
  return doc;
}

const CUISINE_MAP = {
  turkish_restaurant: 'Türk Mutfağı',
  barbecue_restaurant: 'Ocakbaşı',
  steak_house: 'Steakhouse',
  pizza_restaurant: 'Pizza',
  hamburger_restaurant: 'Burger',
  american_restaurant: 'Amerikan',
  sushi_restaurant: 'Suşi',
  japanese_restaurant: 'Japon Mutfağı',
  ramen_restaurant: 'Ramen',
  chinese_restaurant: 'Çin Mutfağı',
  korean_restaurant: 'Kore Mutfağı',
  thai_restaurant: 'Tayland Mutfağı',
  asian_restaurant: 'Asya Mutfağı',
  indian_restaurant: 'Hint Mutfağı',
  italian_restaurant: 'İtalyan',
  mexican_restaurant: 'Meksika',
  mediterranean_restaurant: 'Akdeniz',
  french_restaurant: 'Fransız',
  lebanese_restaurant: 'Lübnan',
  middle_eastern_restaurant: 'Orta Doğu',
  greek_restaurant: 'Yunan',
  spanish_restaurant: 'İspanyol',
  vietnamese_restaurant: 'Vietnam',
  seafood_restaurant: 'Balık',
  vegetarian_restaurant: 'Vejetaryen',
  vegan_restaurant: 'Vegan',
  breakfast_restaurant: 'Kahvaltı',
  brunch_restaurant: 'Brunch',
  fast_food_restaurant: 'Fast Food',
  sandwich_shop: 'Sandviç',
  cafe: 'Kafe',
  coffee_shop: 'Kahve',
  tea_house: 'Çay',
  bakery: 'Fırın',
  ice_cream_shop: 'Dondurma',
  dessert_shop: 'Tatlıcı',
  dessert_restaurant: 'Tatlıcı',
  confectionery: 'Pastane',
  meal_takeaway: 'Paket Servis',
  meal_delivery: 'Delivery',
};

/** Önce bilinen tip eşlemesi (tutarlı TR etiket), sonra Google'ın kendi TR display adı */
function extractCuisine(types, primaryType, primaryDisplay) {
  if (primaryType && CUISINE_MAP[primaryType]) return CUISINE_MAP[primaryType];
  for (const t of types) if (CUISINE_MAP[t]) return CUISINE_MAP[t];
  if (primaryDisplay) return primaryDisplay;
  return 'Restoran';
}

const DISTRICTS = [
  'Kadıköy', 'Beşiktaş', 'Beyoğlu', 'Şişli', 'Üsküdar', 'Bakırköy', 'Ataşehir', 'Maltepe', 'Kartal', 'Pendik',
  'Sarıyer', 'Fatih', 'Beykoz', 'Zeytinburnu', 'Eyüpsultan', 'Başakşehir', 'Kağıthane', 'Bahçelievler', 'Bağcılar',
  'Esenyurt', 'Beylikdüzü', 'Çekmeköy', 'Tuzla', 'Sultanbeyli', 'Sancaktepe', 'Esenler', 'Küçükçekmece', 'Güngören',
  'Bayrampaşa', 'Gaziosmanpaşa', 'Arnavutköy', 'Sultangazi', 'Avcılar', 'Silivri', 'Büyükçekmece', 'Çatalca', 'Adalar',
  'Şile', 'Ümraniye',
];
const DISTRICTS_ASCII = DISTRICTS.map(d => d.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/İ/g, 'I'));

/** Adresten ilçe çıkar — Türkçe ve ASCII yazımlar */
function extractArea(address) {
  for (let i = 0; i < DISTRICTS.length; i++) {
    if (address.includes(DISTRICTS[i]) || address.includes(DISTRICTS_ASCII[i])) return DISTRICTS[i];
  }
  const parts = address.split(',').map(p => p.trim());
  if (parts.length >= 3) {
    const cand = parts[parts.length - 2].replace(/\d{5}/, '').replace(/\/.*$/, '').trim();
    if (cand && cand.length < 30) return cand;
  }
  return 'İstanbul';
}

function estimateCalories(cuisine, type) {
  const ranges = {
    'Kebap': { min: 500, max: 900 }, 'Ocakbaşı': { min: 500, max: 900 }, 'Türk Mutfağı': { min: 400, max: 800 },
    'Pizza': { min: 600, max: 1200 }, 'Burger': { min: 500, max: 1000 }, 'Fast Food': { min: 500, max: 1100 },
    'Suşi': { min: 300, max: 600 }, 'Balık': { min: 350, max: 700 }, 'İtalyan': { min: 450, max: 900 },
    'Vejetaryen': { min: 250, max: 550 }, 'Vegan': { min: 200, max: 500 }, 'Kahvaltı': { min: 350, max: 700 },
    'Kafe': { min: 200, max: 500 }, 'Kahve': { min: 100, max: 400 }, 'Tatlıcı': { min: 300, max: 600 }, 'Dondurma': { min: 150, max: 400 },
  };
  const r = ranges[cuisine] || { min: 350, max: 750 };
  return r[type];
}

/**
 * Foto proxy — Places Photo (New) media endpoint'ini çağırır, görüntüyü akıtır.
 * @returns {Promise<{status:number, contentType?:string, body?:ArrayBuffer}>}
 */
async function fetchPhoto(photoName, maxWidthPx = 800) {
  if (!API_KEY) return { status: 404 };
  const safe = String(photoName).replace(/[^A-Za-z0-9_\-\/]/g, '');
  if (!safe.startsWith('places/') || !safe.includes('/photos/')) return { status: 400 };
  const url = `${PHOTO_BASE}/${safe}/media?maxWidthPx=${Math.min(Math.max(maxWidthPx, 100), 1600)}&key=${API_KEY}`;
  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) return { status: res.status };
    return { status: 200, contentType: res.headers.get('content-type') || 'image/jpeg', body: await res.arrayBuffer() };
  } catch (err) {
    logger.error('Places photo fetch failed', { error: err.message });
    return { status: 502 };
  }
}

function clearExpiredCache() {
  const now = Date.now();
  for (const [key, val] of cache) if (now - val.ts > CACHE_TTL) cache.delete(key);
}
setInterval(clearExpiredCache, 10 * 60 * 1000).unref();

module.exports = { isConfigured, rankScore, searchNearby, searchNearbyMany, transformPlace, extractCuisine, extractArea, fetchPhoto, clearExpiredCache, DEFAULT_TYPES };
