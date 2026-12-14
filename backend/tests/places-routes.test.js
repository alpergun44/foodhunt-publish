/**
 * Nearby routes — admin gate, photo budget (429), no-store, name validation
 */
jest.mock('../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), requestMiddleware: (q, r, n) => n() }));

// Seed fallback için bellek içi sahte DB (gerçek DB'ye dokunulmaz)
jest.mock('../models/db', () => ({ dbHelpers: { find: async () => [], findOne: async () => null, insert: async () => null } }));

const express = require('express');
const ENV_KEYS = ['PLACES_DAILY_MAX_PHOTOS', 'PLACES_DAILY_MAX_PHOTOS_PER_CLIENT', 'PLACES_DAILY_MAX_NEARBY_PER_CLIENT', 'GOOGLE_PLACES_API_KEY', 'ADMIN_TOKEN'];
const savedEnv = {};
let server; let base; let budget;
const realFetch = global.fetch;

async function start(env) {
  for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
  Object.assign(process.env, env);
  let router; let errorHandler;
  jest.isolateModules(() => {
    router = require('../routes/nearby');
    budget = require('../services/budget');
    ({ errorHandler } = require('../utils/errors'));
  });
  const app = express();
  app.use(express.json());
  app.use('/api', router);
  app.use(errorHandler);
  await new Promise(r => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
}

afterEach(async () => {
  global.fetch = realFetch;
  if (server) await new Promise(r => server.close(r));
  server = null;
  for (const k of ENV_KEYS) { if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k]; }
});

const PHOTO = encodeURIComponent('places/abc/photos/def');

describe('admin gate', () => {
  test('save and lookup require admin token', async () => {
    await start({ ADMIN_TOKEN: 'test-admin-token' });
    const save = await fetch(`${base}/nearby/save`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ google_place_id: 'g1' }) });
    expect(save.status).toBe(401);
    const lookup = await fetch(`${base}/nearby/lookup/g1`);
    expect(lookup.status).toBe(401);
    const bad = await fetch(`${base}/nearby/lookup/g1`, { headers: { Authorization: 'Bearer wrong' } });
    expect(bad.status).toBe(401);
  });
});

describe('photo route', () => {
  test('429 when daily photo cap is reached, without calling Google', async () => {
    await start({ PLACES_DAILY_MAX_PHOTOS: '0', GOOGLE_PLACES_API_KEY: 'test-key' });
    const googleFetch = jest.fn();
    global.fetch = (url, ...a) => (String(url).startsWith(base) ? realFetch(url, ...a) : googleFetch(url));
    const res = await fetch(`${base}/places/photo/${PHOTO}`);
    expect(res.status).toBe(429);
    expect(googleFetch).not.toHaveBeenCalled();
  });

  test('success sends Cache-Control: no-store', async () => {
    await start({ PLACES_DAILY_MAX_PHOTOS: '5', GOOGLE_PLACES_API_KEY: 'test-key' });
    const googleFetch = jest.fn().mockResolvedValue({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer });
    global.fetch = (url, ...a) => (String(url).startsWith(base) ? realFetch(url, ...a) : googleFetch(url));
    const res = await fetch(`${base}/places/photo/${PHOTO}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(budget.status().photo.used).toBe(1);
  });

  test('per-client cap: second valid request from same client -> 429, global budget not spent', async () => {
    await start({ PLACES_DAILY_MAX_PHOTOS: '50', PLACES_DAILY_MAX_PHOTOS_PER_CLIENT: '1', GOOGLE_PLACES_API_KEY: 'test-key' });
    const googleFetch = jest.fn().mockResolvedValue({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new Uint8Array([1]).buffer });
    global.fetch = (url, ...a) => (String(url).startsWith(base) ? realFetch(url, ...a) : googleFetch(url));
    expect((await fetch(`${base}/places/photo/${PHOTO}`)).status).toBe(200);
    expect((await fetch(`${base}/places/photo/${PHOTO}`)).status).toBe(429);
    expect(budget.status().photo.used).toBe(1);
    expect(googleFetch).toHaveBeenCalledTimes(1);
  });

  test.each(['junk', 'places/abc', 'places/a/b/photos/c', 'foo/abc/photos/def'])('invalid name %s -> 400, budget untouched', async (name) => {
    await start({ PLACES_DAILY_MAX_PHOTOS: '5', GOOGLE_PLACES_API_KEY: 'test-key' });
    const res = await fetch(`${base}/places/photo/${encodeURIComponent(name)}`);
    expect(res.status).toBe(400);
    expect(budget.status().photo.used).toBe(0);
  });
});

describe('nearby route: radius snap + per-client quota', () => {
  const mk = (id) => ({ id, displayName: { text: id }, rating: 4.5, userRatingCount: 100, location: { latitude: 40.99, longitude: 29.03 }, currentOpeningHours: { openNow: true } });
  const okRes = (n) => ({ ok: true, json: async () => ({ places: Array.from({ length: n }, (_, i) => mk(`p${i}`)) }) });

  test.each([[1400, 1000], [1600, 2000], [3000, 2000], [4000, 5000], [8000, 10000], [99999, 10000], [10, 1000]])(
    'radius %i snaps to %i before the Google call', async (radius, want) => {
      await start({ GOOGLE_PLACES_API_KEY: 'test-key' });
      const googleFetch = jest.fn().mockResolvedValue(okRes(20));
      global.fetch = (url, ...a) => (String(url).startsWith(base) ? realFetch(url, ...a) : googleFetch(url, ...a));
      const res = await fetch(`${base}/nearby?lat=40.9876&lng=29.0258&radius=${radius}`);
      expect(res.status).toBe(200);
      const body = JSON.parse(googleFetch.mock.calls[0][1].body);
      expect(body.locationRestriction.circle.radius).toBe(want);
    });

  test('over the per-client quota serves seed fallback (200), not an error', async () => {
    await start({ GOOGLE_PLACES_API_KEY: 'test-key', PLACES_DAILY_MAX_NEARBY_PER_CLIENT: '1' });
    const googleFetch = jest.fn().mockResolvedValue(okRes(20));
    global.fetch = (url, ...a) => (String(url).startsWith(base) ? realFetch(url, ...a) : googleFetch(url, ...a));
    const a = await (await fetch(`${base}/nearby?lat=40.9876&lng=29.0258`)).json();
    expect(a.meta.source).toBe('google');
    expect(googleFetch).toHaveBeenCalledTimes(1);
    // Önbellek isabeti: kota harcanmaz, yine google
    const b = await (await fetch(`${base}/nearby?lat=40.9876&lng=29.0258`)).json();
    expect(b.meta.source).toBe('google');
    // Yeni hücre: kota dolu → seed
    const res = await fetch(`${base}/nearby?lat=40.9950&lng=29.1000`);
    expect(res.status).toBe(200);
    expect((await res.json()).meta.source).toBe('seed');
    expect(googleFetch).toHaveBeenCalledTimes(1);
  });
});

describe('nearby route: honest "açık" for Google rows', () => {
  const row = (id, openNow) => ({ id, displayName: { text: id }, rating: 4.5, userRatingCount: 100, location: { latitude: 40.99, longitude: 29.03 },
    ...(openNow === undefined ? {} : { currentOpeningHours: { openNow } }) });

  test('drops Google rows whose open status is unknown (null) or closed', async () => {
    await start({ GOOGLE_PLACES_API_KEY: 'test-key' });
    const places = [row('o1', true), row('o2', true), row('o3', true), row('o4', true), row('o5', true), row('u1'), row('u2'), row('c1', false)];
    const googleFetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ places }) });
    global.fetch = (url, ...a) => (String(url).startsWith(base) ? realFetch(url, ...a) : googleFetch(url, ...a));
    const body = await (await fetch(`${base}/nearby?lat=40.9876&lng=29.0258`)).json();
    expect(body.meta.source).toBe('google');
    expect(body.restaurants.map(r => r.google_place_id).sort()).toEqual(['o1', 'o2', 'o3', 'o4', 'o5']);
    expect(body.restaurants.every(r => r.is_open === true)).toBe(true);
    expect(body.meta.open_count).toBe(5);
  });

  test('fewer than 4 confirmed-open Google rows -> seed fallback', async () => {
    await start({ GOOGLE_PLACES_API_KEY: 'test-key' });
    const places = [row('o1', true), row('o2', true), row('u1'), row('u2'), row('u3'), row('u4')];
    const googleFetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ places }) });
    global.fetch = (url, ...a) => (String(url).startsWith(base) ? realFetch(url, ...a) : googleFetch(url, ...a));
    const body = await (await fetch(`${base}/nearby?lat=40.9876&lng=29.0258`)).json();
    expect(body.meta.source).toBe('seed');
  });
});
