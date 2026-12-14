/**
 * /api/nearby (av sahası) ve /api/events — server.js app'i ephemeral portta, Google anahtarsız, NeDB
 */
jest.mock('../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), requestMiddleware: (q, r, n) => n() }));

const ENV_KEYS = ['DB_TYPE', 'GOOGLE_PLACES_API_KEY', 'ADMIN_TOKEN'];
const savedEnv = {};
let server; let base; let dbHelpers; let dbMod;

beforeAll(async () => {
  for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
  process.env.DB_TYPE = 'nedb';
  delete process.env.GOOGLE_PLACES_API_KEY;
  process.env.ADMIN_TOKEN = 'test-admin-token';

  jest.spyOn(console, 'warn').mockImplementation(() => {}); // Firebase yapılandırılmadı uyarısı
  let app;
  jest.isolateModules(() => {
    dbMod = require('../models/db');
    app = require('../server');
  });
  await dbMod.initDB();
  // Test verisi diske yazılmasın: bellek içi koleksiyonlar
  const Datastore = require('nedb-promises');
  dbMod.db.restaurants = Datastore.create();
  dbMod.db.events = Datastore.create();
  dbHelpers = dbMod.dbHelpers;

  const seed = require('../seed.v2.data.json');
  let id = 1000;
  for (const r of seed) await dbHelpers.insert('restaurants', { ...r, id: ++id, is_active: 1 });
  // is_open === false olan kayıt elenmeli
  await dbHelpers.insert('restaurants', { id: ++id, name: 'Kapali Test', cuisine: 'Kafe', area: 'Kadıköy', rating: 5, is_active: 1, is_open: false });

  await new Promise(r => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});

afterAll(async () => {
  if (server) await new Promise(r => server.close(r));
  for (const k of ENV_KEYS) { if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k]; }
});

const MODA = 'lat=40.9876&lng=29.0258';
const TAKSIM = 'lat=41.0370&lng=28.9850';

describe('GET /api/nearby', () => {
  test('Avrupa yakası (Taksim) 422 OUT_OF_AREA', async () => {
    const res = await fetch(`${base}/nearby?${TAKSIM}`);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'OUT_OF_AREA', message: 'Şimdilik yalnızca İstanbul Anadolu yakasındayız.' });
  });

  test('Moda: anahtarsız seed fallback, açık, skora göre azalan', async () => {
    const res = await fetch(`${base}/nearby?${MODA}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.meta.source).toBe('seed');
    expect(body.meta.ilce).toBe('Kadıköy');
    expect(typeof body.meta.open_count).toBe('number');
    expect(body.meta.budget_exhausted).toBe(false);
    expect(body.restaurants.length).toBeGreaterThan(0);
    expect(body.restaurants.every(r => r.is_open !== false)).toBe(true);
    expect(body.restaurants.some(r => r.name === 'Kapali Test')).toBe(false);
    const scores = body.restaurants.map(r => r.score);
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThanOrEqual(scores[i - 1]);
  });

  test('sıralama karıştırılmaz: iki çağrı aynı sırayı verir', async () => {
    const a = await (await fetch(`${base}/nearby?${MODA}`)).json();
    const b = await (await fetch(`${base}/nearby?${MODA}`)).json();
    expect(a.restaurants.map(r => r.id)).toEqual(b.restaurants.map(r => r.id));
  });

  test('limit=40 en fazla 32 satır', async () => {
    const body = await (await fetch(`${base}/nearby?${MODA}&limit=40`)).json();
    expect(body.restaurants.length).toBeLessThanOrEqual(32);
    expect(body.restaurants.length).toBeGreaterThan(16);
  });

  test('geçersiz koordinat 400', async () => {
    const res = await fetch(`${base}/nearby?lat=abc&lng=1`);
    expect(res.status).toBe(400);
  });
});

describe('POST /api/events', () => {
  test('extra içindeki koordinat anahtarları saklanmaz', async () => {
    const sid = `nearby-test-${Date.now()}`;
    const res = await fetch(`${base}/events`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type: 'hunt_start', session_id: sid, extra: { lat: 40.98, Lng: 29.0, coords: [1, 2], note: 'x' } }),
    });
    expect(res.status).toBe(200);
    const ev = await dbHelpers.findOne('events', { session_id: sid });
    const extra = JSON.parse(ev.extra);
    expect(extra).toEqual({ note: 'x' });
  });
});
