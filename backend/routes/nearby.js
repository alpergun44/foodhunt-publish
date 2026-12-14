/**
 * FoodHunt — Nearby/Location-based Routes
 *
 * Endpoints for discovering restaurants based on user's geolocation.
 * Combines Google Places API data with local seed data.
 */
const express = require('express');
const { asyncHandler, ValidationError } = require('../utils/errors');
const { safeStr } = require('../utils/validation');
const { dbHelpers } = require('../models/db');
const { searchNearbyMany, rankScore, fetchPhoto } = require('../services/places');
const { sideOf, isAnatolian } = require('../utils/side');
const { getCategory, matchCategory } = require('../config/categories');
const { distanceKm, snapRadius } = require('../utils/geo');
const { openNowFresh } = require('../utils/hours');
const budget = require('../services/budget');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// ─── Meal Type Filtering ──────────────────────────────────────────────────────
const MEAL_TYPE_FILTERS = {
  protein: { cuisines: ['Kebap', 'Izgara', 'Steak', 'Et'], tags: ['protein', 'et', 'kebap', 'izgara'] },
  cheat: { cuisines: ['Burger', 'Pizza', 'Fast Food', 'Döner'], tags: ['burger', 'pizza', 'fast-food', 'cheat'] },
  healthy: { cuisines: ['Salata', 'Vejetaryen', 'Vegan', 'Sağlıklı'], tags: ['salata', 'sağlıklı', 'vegan', 'vejetaryen', 'diyet'] },
  quick: { cuisines: ['Fast Food', 'Tost', 'Döner', 'Lahmacun'], tags: ['hızlı', 'atıştırmalık', 'fast-food'] },
  dessert: { cuisines: ['Pastane', 'Tatlıcı', 'Kafe', 'Dondurma'], tags: ['tatlı', 'dessert', 'pasta', 'dondurma'] },
  breakfast: { cuisines: ['Kahvaltı', 'Kafe', 'Börek'], tags: ['kahvaltı', 'breakfast', 'börek'] },
  seafood: { cuisines: ['Balık', 'Deniz Ürünleri'], tags: ['balık', 'deniz', 'seafood'] },
};

let _nextNearbyId = Date.now();
function nextNearbyId() {
  const id = ++_nextNearbyId;
  const now = Date.now();
  if (now > _nextNearbyId) _nextNearbyId = now;
  return id;
}

/**
 * GET /api/nearby?lat=&lng=&radius=2000&limit=16&cuisine=&meal_type=&category=
 *
 * Av için yakındaki restoranlar (yalnızca Anadolu yakası).
 * Google ≥ 4 sonuç verirse yalnızca Google; aksi halde (anahtar yok / bütçe bitti)
 * tespit edilen ilçenin seed kayıtları. Skora göre azalan, karıştırılmaz.
 */
const MIN_GOOGLE = 4;
const SEED_REVIEW_COUNT = 50;

router.get('/nearby', asyncHandler(async (req, res) => {
  const { lat, lng, radius = 2000, limit = 16, cuisine, meal_type, category } = req.query;
  const cat = getCategory(category);

  // Validate coordinates
  const latNum = parseFloat(lat);
  const lngNum = parseFloat(lng);
  if (isNaN(latNum) || isNaN(lngNum)) {
    throw new ValidationError('lat ve lng parametreleri gerekli', 'coordinates');
  }
  if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
    throw new ValidationError('Geçersiz koordinatlar', 'coordinates');
  }

  // Anadolu yakası kapısı
  if (!isAnatolian(latNum, lngNum)) {
    return res.status(422).json({ error: 'OUT_OF_AREA', message: 'Şimdilik yalnızca İstanbul Anadolu yakasındayız.' });
  }
  const { ilce } = sideOf(latNum, lngNum);

  const radiusNum = snapRadius(parseInt(radius) || 2000); // 1/2/5/10 km basamakları
  const limitNum = Math.min(parseInt(limit) || 16, 32);

  // 1. Google Places (anlık) — bütçe/anahtar yoksa [] döner
  let googleResults = [];
  try {
    googleResults = await searchNearbyMany(latNum, lngNum, radiusNum, limitNum, {
      includedTypes: cat && !cat.all ? cat.places : undefined,
      openNow: true, // Av her zaman "şu an açık" ister
      clientId: budget.clientKey(req.ip),
    });
    // Dürüst "açık": durum istek anında çalışma saatlerinden hesaplanır (önbellek 6 saate kadar eski olabilir);
    // açık olduğu doğrulanamayan ya da kapalı satır gösterilmez.
    const now = new Date();
    googleResults = googleResults
      .map(({ opening_periods, ...r }) => ({ ...r, is_open: openNowFresh({ ...r, opening_periods }, now) }))
      .filter(r => r.is_open === true);
  } catch (err) {
    // Non-fatal — seed verisine düş
    googleResults = [];
  }

  let combined;
  let source;
  if (googleResults.length >= MIN_GOOGLE) {
    // Seed görselleri stok foto — Google sonuçlarına karıştırılmaz
    combined = googleResults;
    source = 'google';
  } else {
    source = 'seed';
    const q = { is_active: 1 };
    if (cuisine) q.cuisine = safeStr(cuisine, 100);
    if (meal_type && meal_type !== 'all' && MEAL_TYPE_FILTERS[meal_type]) {
      const mf = MEAL_TYPE_FILTERS[meal_type];
      q.$or = [
        { cuisine: { $regex: mf.cuisines.join('|'), $options: 'i' } },
        { tags: { $in: mf.tags.map(t => new RegExp(t, 'i')) } }
      ];
    }
    const allSeed = await dbHelpers.find('restaurants', q);
    const radiusKm = radiusNum / 1000;
    const wanted = ilce ? normalizeArea(ilce) : null;
    combined = allSeed
      .filter(r => {
        if (typeof r.lat === 'number' && typeof r.lng === 'number') {
          return distanceKm(latNum, lngNum, r.lat, r.lng) <= radiusKm;
        }
        return wanted && r.area && normalizeArea(r.area) === wanted;
      })
      .map(r => ({ ...r, score: rankScore(r.rating, SEED_REVIEW_COUNT) }));
  }

  // Av sahası filtresi + mesafe + açık/aktif
  if (cat && !cat.all) combined = combined.filter(r => matchCategory(r, cat));
  combined = combined
    .filter(r => r.is_open !== false && r.is_active)
    .map(r => ({ ...r, distance_km: distanceKm(latNum, lngNum, r.lat, r.lng) }));

  if (cuisine) {
    const c = safeStr(cuisine, 100).toLowerCase();
    combined = combined.filter(r =>
      (r.cuisine || '').toLowerCase().includes(c) ||
      (r.tags || []).some(t => t.toLowerCase().includes(c))
    );
  }

  if (meal_type && meal_type !== 'all' && MEAL_TYPE_FILTERS[meal_type]) {
    const mf = MEAL_TYPE_FILTERS[meal_type];
    combined = combined.filter(r => {
      const matchesCuisine = mf.cuisines.some(c =>
        (r.cuisine || '').toLowerCase().includes(c.toLowerCase())
      );
      const matchesTags = (r.tags || []).some(tag =>
        mf.tags.some(t => tag.toLowerCase().includes(t.toLowerCase()))
      );
      return matchesCuisine || matchesTags;
    });
  }

  // Skora göre azalan (kararlı), karıştırma yok
  combined.sort((a, b) => (b.score || 0) - (a.score || 0));
  const result = combined.slice(0, limitNum);

  res.json({
    restaurants: result,
    meta: {
      source,
      ilce,
      open_count: result.length,
      budget_exhausted: budget.status().nearby.used >= budget.status().nearby.max,
    },
  });
}));

/**
 * GET /api/nearby/areas?lat=&lng=
 *
 * Returns available areas near the user's location
 * with restaurant counts from both Google and seed data.
 */
router.get('/nearby/areas', asyncHandler(async (req, res) => {
  const { lat, lng } = req.query;
  const latNum = parseFloat(lat);
  const lngNum = parseFloat(lng);

  // Get seed data areas
  const all = await dbHelpers.find('restaurants', { is_active: 1 });
  const areaMap = {};
  for (const r of all) {
    if (r.area) areaMap[r.area] = (areaMap[r.area] || 0) + 1;
  }

  // Sort by proximity if coordinates provided
  let areas = Object.entries(areaMap).map(([area, count]) => ({
    area,
    count,
    distance: (!isNaN(latNum) && !isNaN(lngNum))
      ? getAreaDistance(area, latNum, lngNum)
      : null,
  }));

  if (!isNaN(latNum) && !isNaN(lngNum)) {
    areas.sort((a, b) => (a.distance || Infinity) - (b.distance || Infinity));
  } else {
    areas.sort((a, b) => b.count - a.count);
  }

  res.json(areas);
}));

/**
 * POST /api/nearby/save
 *
 * Save a Google Places restaurant to the local database
 * (so it persists for tournament history, favorites, etc.)
 */
router.get('/nearby/lookup/:google_place_id', requireAdmin, asyncHandler(async (req, res) => {
  const gpid = safeStr(req.params.google_place_id, 200);

  // Check if already saved
  const existing = await dbHelpers.findOne('restaurants', { google_place_id: gpid });
  if (existing) return res.json(existing);

  // Not found — caller should send the full data via POST
  res.status(404).json({ error: 'Restaurant not in local DB. Use POST to save.' });
}));

router.post('/nearby/save', requireAdmin, asyncHandler(async (req, res) => {
  const data = req.body;
  if (!data.google_place_id) {
    throw new ValidationError('google_place_id gerekli', 'google_place_id');
  }

  // Check duplicate
  const existing = await dbHelpers.findOne('restaurants', { google_place_id: data.google_place_id });
  if (existing) return res.json(existing);

  // Save to local DB
  const doc = {
    id: nextNearbyId(),
    google_place_id: data.google_place_id,
    name: safeStr(data.name, 200) || 'Bilinmeyen',
    cuisine: safeStr(data.cuisine, 100) || 'Restoran',
    area: safeStr(data.area, 100) || 'İstanbul',
    rating: Math.min(5, Math.max(0, parseFloat(data.rating) || 0)),
    price_level: Math.min(4, Math.max(1, parseInt(data.price_level) || 2)),
    calories_min: parseInt(data.calories_min) || 350,
    calories_max: parseInt(data.calories_max) || 750,
    image_url: safeStr(data.image_url, 500) || '',
    description: safeStr(data.description, 500) || '',
    address: safeStr(data.address, 300) || '',
    phone: safeStr(data.phone, 20) || '',
    lat: parseFloat(data.lat) || null,
    lng: parseFloat(data.lng) || null,
    google_maps_url: safeStr(data.google_maps_url, 500) || '',
    website: safeStr(data.website, 500) || '',
    yemeksepeti_link: safeStr(data.yemeksepeti_link, 500) || '',
    getir_link: safeStr(data.getir_link, 500) || '',
    trendyol_link: safeStr(data.trendyol_link, 500) || '',
    tags: Array.isArray(data.tags) ? data.tags.slice(0, 10) : [],
    is_active: 1,
    source: 'google_places',
    created_at: new Date().toISOString(),
  };

  await dbHelpers.insert('restaurants', doc);
  res.status(201).json(doc);
}));

/**
 * GET /api/places/photo/:name — Places foto proxy (anahtar gizli, günlük kapak, cache yok)
 */
router.get('/places/photo/:name(*)', asyncHandler(async (req, res) => {
  // Önce doğrula: geçersiz isimler Google'a gitmez, bütçeyi de tüketmez.
  if (!/^places\/[^/]+\/photos\/[^/]+$/.test(String(req.params.name))) return res.status(400).end();
  if (!budget.takeClientPhoto(budget.clientKey(req.ip))) return res.status(429).end();
  if (!budget.take('photo')) return res.status(429).end();
  const w = parseInt(req.query.w) || 800;
  const out = await fetchPhoto(req.params.name, w);
  if (out.status !== 200) return res.status(out.status === 404 ? 404 : 502).end();
  res.set('Content-Type', out.contentType);
  res.set('Cache-Control', 'no-store');
  res.send(Buffer.from(out.body));
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalizeArea(s) {
  return String(s).toLowerCase()
    .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Get approximate distance between a named area and coordinates
 */
function getAreaDistance(areaName, lat, lng) {
  const centers = {
    'Kadikoy': { lat: 40.9828, lng: 29.0290 },
    'Besiktas': { lat: 41.0420, lng: 29.0070 },
    'Beyoglu': { lat: 41.0370, lng: 28.9770 },
    'Sisli': { lat: 41.0600, lng: 28.9870 },
    'Uskudar': { lat: 41.0235, lng: 29.0153 },
    'Fatih': { lat: 41.0186, lng: 28.9497 },
    'Bakirkoy': { lat: 40.9800, lng: 28.8720 },
    'Atasehir': { lat: 40.9830, lng: 29.1100 },
  };

  const center = centers[areaName];
  if (!center) return null;

  // Haversine approximation in km
  const R = 6371;
  const dLat = (lat - center.lat) * Math.PI / 180;
  const dLng = (lng - center.lng) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(center.lat * Math.PI / 180) * Math.cos(lat * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

module.exports = router;
