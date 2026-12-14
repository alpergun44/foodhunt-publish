/**
 * FoodHunt — İstanbul Places batch senkronizasyonu
 *
 * Ne yapar:
 *  - 39 ilçeyi (config/istanbul.js) altıgen ızgarayla tarar
 *  - Her ızgara noktasında her av sahası (kategori) için Nearby Search (New) çağırır
 *  - google_place_id ile upsert eder; FoodHunt'ın kendi alanlarını (sipariş linkleri,
 *    imza ürünler, restoran-onaylı veri) EZMEZ, yalnızca Google kaynaklı alanları tazeler
 *  - Tam taranan ilçelerde görülmeyen Google kaynaklı kayıtları `stale: true` işaretler
 *
 * Maliyet güvenliği:
 *  - PLACES_SYNC_MAX_CALLS: bir koşuda yapılacak azami Nearby çağrısı (varsayılan 1500)
 *  - PLACES_SYNC_TIERS: taranacak ilçe katmanları (varsayılan "1,2")
 *  - PLACES_SYNC_STEP_KM / PLACES_SYNC_RADIUS_M: ızgara adımı ve çağrı yarıçapı
 *  - Anahtar yoksa koşu sessizce atlanır.
 *
 * Zamanlama:
 *  - PLACES_SYNC_ENABLED=true ise server açılışında scheduler başlar
 *  - PLACES_SYNC_INTERVAL_HOURS (varsayılan 168 = haftalık)
 *  - Son koşu events koleksiyonunda tutulur; redeploy'da gereksiz tekrar yok
 */
const logger = require('../utils/logger');
const { dbHelpers } = require('../models/db');
const { ISTANBUL_DISTRICTS } = require('../config/istanbul');
const { CATEGORIES, classify } = require('../config/categories');
const { gridPoints } = require('../utils/geo');
const places = require('./places');

const EVENT_TYPE = 'places_sync_run';

const DEFAULTS = {
  maxCalls: parseInt(process.env.PLACES_SYNC_MAX_CALLS) || 1500,
  tiers: (process.env.PLACES_SYNC_TIERS || '1,2').split(',').map(n => parseInt(n)).filter(Boolean),
  stepKm: parseFloat(process.env.PLACES_SYNC_STEP_KM) || 1.4,
  radiusM: parseInt(process.env.PLACES_SYNC_RADIUS_M) || 1000,
  intervalHours: parseInt(process.env.PLACES_SYNC_INTERVAL_HOURS) || 168,
  districts: (process.env.PLACES_SYNC_DISTRICTS || '').split(',').map(s => s.trim()).filter(Boolean),
  categories: (process.env.PLACES_SYNC_CATEGORIES || '').split(',').map(s => s.trim()).filter(Boolean),
};

let _running = false;
let _lastSummary = null;
let _idCounter = 0;

function nextId() {
  _idCounter = Math.max(_idCounter + 1, Date.now());
  return _idCounter;
}

/** Google kaynaklı, tazelenebilir alanlar — FoodHunt'ın kendi verisi dışarıda */
const REFRESHABLE = [
  'name', 'cuisine', 'area', 'rating', 'rating_count', 'price_level', 'address', 'phone',
  'lat', 'lng', 'google_maps_url', 'website', 'business_status', 'place_types', 'primary_type',
  'photo_ref', 'last_refreshed_at',
];

/** Tek bir restoranı upsert et → 'inserted' | 'updated' */
async function upsert(doc, runId) {
  const existing = await dbHelpers.findOne('restaurants', { google_place_id: doc.google_place_id });
  if (!existing) {
    await dbHelpers.insert('restaurants', { ...doc, id: nextId(), sync_run_id: runId, stale: false });
    return 'inserted';
  }

  const set = { sync_run_id: runId, stale: false };
  for (const f of REFRESHABLE) if (doc[f] !== undefined && doc[f] !== null && doc[f] !== '') set[f] = doc[f];
  // Restoran-onaylı (kendi) verimiz varsa isim/adres gibi alanları Google'a ezdirme
  if (existing.data_source === 'restoran_onayli' || existing.data_source === 'manuel') {
    delete set.name; delete set.cuisine; delete set.address; delete set.phone;
  }
  // Foto: kendi yüklediğimiz görsel varsa koru
  if (!existing.image_url || String(existing.image_url).startsWith('/api/places/photo/')) set.image_url = doc.image_url;
  // Kategori etiketleri — birleştir
  const merged = { ...existing, ...set };
  set.category_ids = Array.from(new Set([...(existing.category_ids || []), ...classify(merged)]));
  // Kapanan işletme
  if (doc.business_status && doc.business_status !== 'OPERATIONAL') set.is_active = 0;
  else if (existing.is_active === 0 && existing.deactivated_by === 'sync') set.is_active = 1;

  await dbHelpers.update('restaurants', { google_place_id: doc.google_place_id }, { $set: set });
  return 'updated';
}

/** Tarama planını üret: [{ilce, lat, lng, category}] */
function buildPlan(opts) {
  let districts = ISTANBUL_DISTRICTS.filter(d =>
    (opts.districts.length ? opts.districts.includes(d.ilce) : opts.tiers.includes(d.tier))
  );
  // Round-robin: önceki koşu bir ilçede kaldıysa oradan devam et (bütçe kapaklı koşular İstanbul'u turlar)
  if (opts.startAfter) {
    const i = districts.findIndex(d => d.ilce === opts.startAfter);
    if (i !== -1) districts = [...districts.slice(i + 1), ...districts.slice(0, i + 1)];
  }
  const cats = CATEGORIES.filter(c => !c.all && (opts.categories.length ? opts.categories.includes(c.id) : true));
  const plan = [];
  for (const d of districts) {
    const pts = gridPoints(d.lat, d.lng, d.cover, opts.stepKm);
    for (const p of pts) for (const c of cats) plan.push({ ilce: d.ilce, lat: p.lat, lng: p.lng, category: c });
  }
  return { plan, districts: districts.map(d => d.ilce), categories: cats.map(c => c.id) };
}

/** Koşuyu çalıştır */
async function runSync(overrides = {}) {
  const opts = { ...DEFAULTS, ...overrides };
  if (_running) return { skipped: true, reason: 'already_running' };
  if (!places.isConfigured()) {
    logger.warn('Places sync skipped — GOOGLE_PLACES_API_KEY yok');
    return { skipped: true, reason: 'no_api_key' };
  }

  _running = true;
  const runId = `sync_${Date.now()}`;
  const startedAt = new Date();
  if (opts.startAfter === undefined) {
    const prev = await lastRun().catch(() => null);
    opts.startAfter = prev?.cursorIlce || null;
  }
  const { plan, districts, categories } = buildPlan(opts);
  const summary = { runId, startedAt: startedAt.toISOString(), planned: plan.length, calls: 0, found: 0, inserted: 0, updated: 0, stale: 0, districts, categories, capped: false, dryRun: !!opts.dryRun };
  logger.info('Places sync started', { runId, planned: plan.length, maxCalls: opts.maxCalls, districts: districts.length, categories: categories.length });

  const seenIds = new Set();
  const completedDistricts = new Set();
  let currentIlce = null, ilceBroken = false;

  try {
    for (const step of plan) {
      if (summary.calls >= opts.maxCalls) { summary.capped = true; ilceBroken = true; break; }
      if (currentIlce !== step.ilce) {
        if (currentIlce && !ilceBroken) completedDistricts.add(currentIlce);
        currentIlce = step.ilce; ilceBroken = false;
      }
      if (opts.dryRun) { summary.calls++; continue; }

      summary.calls++;
      const results = await places.searchNearby(step.lat, step.lng, opts.radiusM, 20, { includedTypes: step.category.places });
      for (const r of results) {
        if (seenIds.has(r.google_place_id)) continue;
        seenIds.add(r.google_place_id);
        summary.found++;
        r.category_ids = Array.from(new Set([...(r.category_ids || []), step.category.id]));
        r.area = r.area === 'İstanbul' ? step.ilce : r.area;
        const outcome = await upsert(r, runId);
        summary[outcome]++;
      }
      await new Promise(res => setTimeout(res, opts.delayMs ?? 60)); // nazik hız
    }
    if (currentIlce && !ilceBroken && !summary.capped) completedDistricts.add(currentIlce);

    // Tam taranan ilçelerde görülmeyen Google kayıtlarını stale işaretle
    if (!opts.dryRun) {
      for (const ilce of completedDistricts) {
        const olds = await dbHelpers.find('restaurants', { area: ilce, source: 'google_places' });
        for (const r of olds) {
          if (r.sync_run_id !== runId && !r.stale) {
            await dbHelpers.update('restaurants', { id: r.id }, { $set: { stale: true, stale_since: startedAt.toISOString() } });
            summary.stale++;
          }
        }
      }
    }
  } catch (err) {
    summary.error = err.message;
    logger.error('Places sync failed', { runId, error: err.message });
  } finally {
    _running = false;
  }

  summary.finishedAt = new Date().toISOString();
  summary.durationSec = Math.round((Date.now() - startedAt.getTime()) / 1000);
  summary.completedDistricts = Array.from(completedDistricts);
  // İmleç: tam biten son ilçe — bir sonraki koşu buradan devam eder
  summary.cursorIlce = summary.completedDistricts.length ? summary.completedDistricts[summary.completedDistricts.length - 1] : (opts.startAfter || null);
  _lastSummary = summary;
  try {
    await dbHelpers.insert('events', { event_type: EVENT_TYPE, data: summary, created_at: summary.finishedAt });
  } catch { /* ignore */ }
  logger.info('Places sync finished', summary);
  return summary;
}

async function lastRun() {
  if (_lastSummary) return _lastSummary;
  const rows = await dbHelpers.find('events', { event_type: EVENT_TYPE }, { sort: { created_at: -1 }, limit: 1 });
  return rows[0]?.data || null;
}

function status() {
  return { running: _running, last: _lastSummary, config: { ...DEFAULTS, enabled: process.env.PLACES_SYNC_ENABLED === 'true', hasKey: places.isConfigured() } };
}

/** Server açılışında çağrılır */
async function startScheduler() {
  if (process.env.PLACES_SYNC_ENABLED !== 'true') {
    logger.info('Places sync scheduler kapalı (PLACES_SYNC_ENABLED != true)');
    return;
  }
  if (!places.isConfigured()) {
    logger.warn('Places sync scheduler: API anahtarı yok, bekliyor');
    return;
  }
  const intervalMs = DEFAULTS.intervalHours * 3600 * 1000;
  const last = await lastRun();
  const lastTs = last?.finishedAt ? new Date(last.finishedAt).getTime() : 0;
  const due = Math.max(2 * 60 * 1000, lastTs + intervalMs - Date.now()); // en erken 2 dk sonra
  logger.info('Places sync scheduler aktif', { intervalHours: DEFAULTS.intervalHours, firstRunInMin: Math.round(due / 60000) });

  const tick = async () => {
    try { await runSync(); } catch (e) { logger.error('Scheduled sync error', { error: e.message }); }
    setTimeout(tick, intervalMs).unref();
  };
  setTimeout(tick, due).unref();
}

module.exports = { runSync, startScheduler, status, lastRun, buildPlan, DEFAULTS };
