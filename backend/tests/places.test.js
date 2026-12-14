/**
 * Places service — score, budget guard, attribution
 */
jest.mock('../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
const ENV_KEYS = ['PLACES_DAILY_MAX_CALLS', 'PLACES_DAILY_MAX_PHOTOS', 'GOOGLE_PLACES_API_KEY'];
const savedEnv = {};
beforeAll(() => { for (const k of ENV_KEYS) savedEnv[k] = process.env[k]; });
afterEach(() => {
  for (const k of ENV_KEYS) { if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k]; }
  delete global.fetch;
});

function load(env = {}) {
  Object.assign(process.env, env);
  let mods;
  jest.isolateModules(() => {
    mods = { places: require('../services/places'), budget: require('../services/budget') };
  });
  return mods;
}

describe('rankScore', () => {
  const { places } = load();
  test('few reviews do not beat many good reviews', () => {
    expect(places.rankScore(4.9, 3)).toBeLessThan(places.rankScore(4.5, 800));
  });
  test('zero rating or count yields 0', () => {
    expect(places.rankScore(0, 0)).toBe(0);
    expect(places.rankScore(4.5, 0)).toBe(0);
    expect(places.rankScore(0, 100)).toBe(0);
  });
  test('count equal to prior m collapses to the rating when R=C', () => {
    expect(places.rankScore(4.0, 50)).toBeCloseTo(4.0, 5);
  });
});

describe('transformPlace', () => {
  test('exposes photo attribution and score', () => {
    const { places } = load();
    const r = places.transformPlace({
      id: 'x', displayName: { text: 'A' }, rating: 4.6, userRatingCount: 120,
      photos: [{ name: 'places/x/photos/y', authorAttributions: [{ displayName: 'Ayşe K.' }] }],
    });
    expect(r.photo_attribution).toBe('Ayşe K.');
    expect(r.score).toBeGreaterThan(4);
    expect(r.image_url).toBe(`/api/places/photo/${encodeURIComponent('places/x/photos/y')}`);
  });
  test('empty attribution when no photo', () => {
    const { places } = load();
    expect(places.transformPlace({ id: 'z', displayName: { text: 'B' } }).photo_attribution).toBe('');
  });
});

describe('budget', () => {
  test('nearby cap is enforced', () => {
    const { budget } = load({ PLACES_DAILY_MAX_CALLS: '2' });
    expect(budget.take('nearby')).toBe(true);
    expect(budget.take('nearby')).toBe(true);
    expect(budget.take('nearby')).toBe(false);
    expect(budget.status().nearby).toEqual({ used: 2, max: 2 });
  });
  test('photo cap is independent', () => {
    const { budget } = load({ PLACES_DAILY_MAX_CALLS: '1', PLACES_DAILY_MAX_PHOTOS: '1' });
    expect(budget.take('nearby')).toBe(true);
    expect(budget.take('photo')).toBe(true);
    expect(budget.take('photo')).toBe(false);
  });
  test('counters reset at Istanbul midnight', () => {
    const { budget } = load({ PLACES_DAILY_MAX_CALLS: '1' });
    const realNow = Date.now;
    try {
      Date.now = () => Date.UTC(2026, 0, 1, 20, 0, 0); // 23:00 Istanbul, Jan 1
      expect(budget.take('nearby')).toBe(true);
      expect(budget.take('nearby')).toBe(false);
      Date.now = () => Date.UTC(2026, 0, 1, 21, 0, 1); // 00:00:01 Istanbul, Jan 2
      expect(budget.take('nearby')).toBe(true);
    } finally { Date.now = realNow; }
  });
  test('defaults are 300 / 3000', () => {
    delete process.env.PLACES_DAILY_MAX_CALLS; delete process.env.PLACES_DAILY_MAX_PHOTOS;
    const { budget } = load();
    expect(budget.status()).toEqual({ nearby: { used: 0, max: 300 }, photo: { used: 0, max: 3000 } });
  });
});

describe('searchNearby / searchNearbyMany', () => {
  test('returns [] without calling Google when budget exhausted', async () => {
    const { places, budget } = load({ PLACES_DAILY_MAX_CALLS: '1', GOOGLE_PLACES_API_KEY: 'test-key' });
    global.fetch = jest.fn();
    budget.take('nearby');
    await expect(places.searchNearby(40.99, 29.03, 1000, 20)).resolves.toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  const mk = (id) => ({ id, displayName: { text: id }, rating: 4.5, userRatingCount: 100, location: { latitude: 41, longitude: 29 } });
  const okRes = (ids) => ({ ok: true, json: async () => ({ places: ids.map(mk) }) });

  test('searchNearbyMany makes one call when enough results', async () => {
    const { places } = load({ GOOGLE_PLACES_API_KEY: 'test-key' });
    global.fetch = jest.fn().mockResolvedValue(okRes(['a', 'b', 'c']));
    const out = await places.searchNearbyMany(41.001, 29.001, 1000, 3);
    expect(out).toHaveLength(3);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(global.fetch.mock.calls[0][1].body).rankPreference).toBe('POPULARITY');
  });

  test('searchNearbyMany tops up with DISTANCE call and dedupes', async () => {
    const { places } = load({ GOOGLE_PLACES_API_KEY: 'test-key' });
    global.fetch = jest.fn()
      .mockResolvedValueOnce(okRes(['a', 'b']))
      .mockResolvedValueOnce(okRes(['b', 'c', 'd']));
    const out = await places.searchNearbyMany(41.002, 29.002, 1000, 4);
    expect(out.map(r => r.google_place_id)).toEqual(['a', 'b', 'c', 'd']);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(global.fetch.mock.calls[1][1].body).rankPreference).toBe('DISTANCE');
  });
});
