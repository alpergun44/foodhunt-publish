#!/usr/bin/env node
/**
 * FoodHunt — İstanbul Places senkronizasyonu (CLI)
 *
 * Kullanım:
 *   node scripts/sync-istanbul.js                 # env ayarlarıyla koş
 *   node scripts/sync-istanbul.js --plan          # sadece plan/maliyet tahmini, çağrı yok
 *   node scripts/sync-istanbul.js --districts Kadıköy,Tuzla --categories kebap,burger_pizza
 *   node scripts/sync-istanbul.js --tiers 1 --max-calls 400
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { initDB, closeDB } = require('../models/db');
const sync = require('../services/sync');

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const v = process.argv[i + 1];
  return (!v || v.startsWith('--')) ? true : v;
}

(async () => {
  const overrides = {};
  const d = arg('districts'); if (typeof d === 'string') overrides.districts = d.split(',').map(s => s.trim());
  const c = arg('categories'); if (typeof c === 'string') overrides.categories = c.split(',').map(s => s.trim());
  const t = arg('tiers'); if (typeof t === 'string') overrides.tiers = t.split(',').map(Number);
  const m = arg('max-calls'); if (typeof m === 'string') overrides.maxCalls = parseInt(m);
  const planOnly = arg('plan', false) === true;

  if (planOnly) {
    const { plan, districts, categories } = sync.buildPlan({ ...sync.DEFAULTS, ...overrides });
    const perK = 35; // $/1000 Nearby Search (Pro SKU) — implementasyondan önce güncel fiyatı doğrula
    console.log(`İlçe: ${districts.length} · Kategori: ${categories.length} · Planlanan çağrı: ${plan.length}`);
    console.log(`Tahmini maliyet (≈$${perK}/1000): ~$${(plan.length * perK / 1000).toFixed(0)}  (max-calls sınırı: ${overrides.maxCalls || sync.DEFAULTS.maxCalls})`);
    const byIlce = {};
    for (const p of plan) byIlce[p.ilce] = (byIlce[p.ilce] || 0) + 1;
    for (const [k, v] of Object.entries(byIlce).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(16)} ${v}`);
    return;
  }

  await initDB();
  const summary = await sync.runSync(overrides);
  console.log(JSON.stringify(summary, null, 2));
  await closeDB();
})().catch(err => { console.error(err); process.exit(1); });
