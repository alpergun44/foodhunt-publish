/**
 * Nearby routes — admin gate, photo budget (429), no-store, name validation
 */
jest.mock('../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), requestMiddleware: (q, r, n) => n() }));

const express = require('express');
const ENV_KEYS = ['PLACES_DAILY_MAX_PHOTOS', 'PLACES_DAILY_MAX_PHOTOS_PER_CLIENT', 'GOOGLE_PLACES_API_KEY', 'ADMIN_TOKEN'];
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
