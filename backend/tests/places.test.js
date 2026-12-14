/**
 * Places service — score, budget guard, attribution
 */
jest.mock('../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
const ENV_KEYS = ['PLACES_DAILY_MAX_CALLS', 'PLACES_DAILY_MAX_PHOTOS', 'PLACES_DAILY_MAX_NEARBY_PER_CLIENT', 'GOOGLE_PLACES_API_KEY'];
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
  test('id is stable and unique: g:<place_id>', () => {
    const { places } = load();
    const a = places.transformPlace({ id: 'ChIJa', displayName: { text: 'A' } }, 0);
    const b = places.transformPlace({ id: 'ChIJb', displayName: { text: 'B' } }, 0);
    expect(a.id).toBe('g:ChIJa');
    expect(b.id).toBe('g:ChIJb');
    expect(places.transformPlace({ id: 'ChIJa', displayName: { text: 'A' } }, 7).id).toBe('g:ChIJa');
    expect(a.google_place_id).toBe('ChIJa');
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

  test('searchNearbyMany tops up with DISTANCE when want > 20 and POPULARITY gave < 16, and dedupes', async () => {
    const { places } = load({ GOOGLE_PLACES_API_KEY: 'test-key' });
    global.fetch = jest.fn()
      .mockResolvedValueOnce(okRes(['a', 'b']))
      .mockResolvedValueOnce(okRes(['b', 'c', 'd']));
    const out = await places.searchNearbyMany(41.002, 29.002, 1000, 32);
    expect(out.map(r => r.google_place_id)).toEqual(['a', 'b', 'c', 'd']);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(global.fetch.mock.calls[1][1].body).rankPreference).toBe('DISTANCE');
  });

  const ids = (n) => Array.from({ length: n }, (_, i) => `p${i}`);

  test('searchNearbyMany: want 32 but POPULARITY gave 16 unique -> single paid call', async () => {
    const { places } = load({ GOOGLE_PLACES_API_KEY: 'test-key' });
    global.fetch = jest.fn().mockResolvedValue(okRes(ids(16)));
    const out = await places.searchNearbyMany(41.003, 29.003, 1000, 32);
    expect(out).toHaveLength(16);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('searchNearbyMany: want 32 and POPULARITY gave 15 -> DISTANCE top-up', async () => {
    const { places } = load({ GOOGLE_PLACES_API_KEY: 'test-key' });
    global.fetch = jest.fn().mockResolvedValueOnce(okRes(ids(15))).mockResolvedValueOnce(okRes(['x', 'y']));
    const out = await places.searchNearbyMany(41.004, 29.004, 1000, 32);
    expect(out).toHaveLength(17);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  test('searchNearbyMany: want <= 20 never tops up even with few results', async () => {
    const { places } = load({ GOOGLE_PLACES_API_KEY: 'test-key' });
    global.fetch = jest.fn().mockResolvedValue(okRes(['a', 'b']));
    const out = await places.searchNearbyMany(41.005, 29.005, 1000, 16);
    expect(out).toHaveLength(2);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('per-client nearby quota', () => {
  test('takeClientNearby caps per client, default 30', () => {
    delete process.env.PLACES_DAILY_MAX_NEARBY_PER_CLIENT;
    const { budget } = load();
    for (let i = 0; i < 30; i++) expect(budget.takeClientNearby('1.2.3.4')).toBe(true);
    expect(budget.takeClientNearby('1.2.3.4')).toBe(false);
    expect(budget.takeClientNearby('5.6.7.8')).toBe(true);
  });

  test('nearby and photo per-client counters are independent', () => {
    const { budget } = load({ PLACES_DAILY_MAX_NEARBY_PER_CLIENT: '1' });
    expect(budget.takeClientNearby('c')).toBe(true);
    expect(budget.takeClientNearby('c')).toBe(false);
    expect(budget.takeClientPhoto('c')).toBe(true);
  });

  test('clientKey: IPv4 as is, IPv4-mapped unwrapped, IPv6 by /64', () => {
    const { budget } = load();
    expect(budget.clientKey('1.2.3.4')).toBe('1.2.3.4');
    expect(budget.clientKey('::ffff:1.2.3.4')).toBe('1.2.3.4');
    expect(budget.clientKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
    expect(budget.clientKey('2001:db8:1:2:ffff:1:2:3')).toBe('2001:db8:1:2::/64');
    expect(budget.clientKey('2001:DB8:0001:0002::9')).toBe('2001:db8:1:2::/64');
    expect(budget.clientKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(budget.clientKey(undefined)).toBe('unknown');
  });

  const mk = (id) => ({ id, displayName: { text: id }, rating: 4.5, userRatingCount: 100, location: { latitude: 41, longitude: 29 } });
  const okRes = (ids) => ({ ok: true, json: async () => ({ places: ids.map(mk) }) });

  test('searchNearby: over client quota returns [] without calling Google; cache hits are free', async () => {
    const { places, budget } = load({ PLACES_DAILY_MAX_NEARBY_PER_CLIENT: '1', GOOGLE_PLACES_API_KEY: 'test-key' });
    global.fetch = jest.fn().mockResolvedValue(okRes(['a']));
    expect(await places.searchNearby(41.101, 29.101, 1000, 20, { clientId: 'c1' })).toHaveLength(1);
    // aynı hücre: önbellek isabeti, kota harcanmaz
    expect(await places.searchNearby(41.101, 29.101, 1000, 20, { clientId: 'c1' })).toHaveLength(1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    // yeni hücre: gerçek çağrı gerekir, kota dolu → []
    expect(await places.searchNearby(41.201, 29.201, 1000, 20, { clientId: 'c1' })).toEqual([]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(budget.status().nearby.used).toBe(1);
    // başka istemci etkilenmez
    expect(await places.searchNearby(41.201, 29.201, 1000, 20, { clientId: 'c2' })).toHaveLength(1);
  });
});
