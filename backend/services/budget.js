/**
 * FoodHunt — Places günlük bütçe koruması
 *
 * Google'a giden Nearby ve Photo çağrılarını günlük sayar; kapak dolunca take() false döner.
 * Sayaçlar Europe/Istanbul gece yarısında sıfırlanır (UTC+3 sabit, yaz saati yok).
 * Sayaçlar bellektedir: süreç yeniden başlarsa sıfırlanır (kasıtlı, basit koruma).
 *
 * Env: PLACES_DAILY_MAX_CALLS (300), PLACES_DAILY_MAX_PHOTOS (3000), PLACES_DAILY_MAX_PHOTOS_PER_CLIENT (200),
 *      PLACES_DAILY_MAX_NEARBY_PER_CLIENT (30)
 */
const TR_OFFSET_MS = 3 * 3600e3;

function envInt(name, def) {
  const n = parseInt(process.env[name], 10);
  return Number.isFinite(n) && n >= 0 ? n : def;
}

const MAX = {
  nearby: envInt('PLACES_DAILY_MAX_CALLS', 300),
  photo: envInt('PLACES_DAILY_MAX_PHOTOS', 3000),
};

const used = { nearby: 0, photo: 0 };

// İstemci başına günlük foto kotası (tek bir anonim istemci küresel bütçeyi tüketemesin).
const MAX_PER_CLIENT = envInt('PLACES_DAILY_MAX_PHOTOS_PER_CLIENT', 200);
// İstemci başına günlük Nearby kotası (yalnızca gerçek Google çağrısında sayılır; önbellek bedava).
const MAX_NEARBY_PER_CLIENT = envInt('PLACES_DAILY_MAX_NEARBY_PER_CLIENT', 30);
const MAX_CLIENTS = 50000; // harita sınırı; gün dönümünde de sıfırlanır
const perClient = new Map();
const perClientNearby = new Map();
let dayKey = '';

function istanbulDay() {
  return new Date(Date.now() + TR_OFFSET_MS).toISOString().slice(0, 10);
}

function rollover() {
  const today = istanbulDay();
  if (today !== dayKey) {
    dayKey = today;
    used.nearby = 0;
    used.photo = 0;
    perClient.clear();
    perClientNearby.clear();
  }
}

/** Bir çağrı hakkı tüket. @param {'nearby'|'photo'} kind @returns {boolean} */
function take(kind) {
  if (!(kind in MAX)) return false;
  rollover();
  if (used[kind] >= MAX[kind]) return false;
  used[kind] += 1;
  return true;
}

function takeFrom(map, max, clientId) {
  rollover();
  const id = String(clientId || 'unknown');
  const n = map.get(id) || 0;
  if (n >= max) return false;
  if (n === 0 && map.size >= MAX_CLIENTS) return false; // bellek koruması
  map.set(id, n + 1);
  return true;
}

/** İstemci başına günlük foto hakkı tüket. @param {string} clientId (clientKey(req.ip)) @returns {boolean} */
function takeClientPhoto(clientId) {
  return takeFrom(perClient, MAX_PER_CLIENT, clientId);
}

/** İstemci başına günlük Nearby hakkı tüket (yalnızca Google'a gidilecekse). @returns {boolean} */
function takeClientNearby(clientId) {
  return takeFrom(perClientNearby, MAX_NEARBY_PER_CLIENT, clientId);
}

/**
 * İstemci anahtarı: IPv4 olduğu gibi; IPv4-mapped IPv6 (::ffff:a.b.c.d) IPv4'e açılır;
 * IPv6 /64 önekine indirgenir (tek abonelik adres döndürerek kotayı aşamasın).
 */
function clientKey(ip) {
  let s = String(ip || '').trim().toLowerCase();
  if (!s) return 'unknown';
  const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  if (!s.includes(':')) return s;
  s = s.split('%')[0];
  const [head, tail] = s.split('::');
  const h = head ? head.split(':') : [];
  const t = tail !== undefined && tail ? tail.split(':') : [];
  const groups = tail !== undefined ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  const prefix = groups.slice(0, 4).map(g => (parseInt(g, 16) || 0).toString(16));
  while (prefix.length < 4) prefix.push('0');
  return `${prefix.join(':')}::/64`;
}

function status() {
  rollover();
  return {
    nearby: { used: used.nearby, max: MAX.nearby },
    photo: { used: used.photo, max: MAX.photo },
  };
}

module.exports = { take, takeClientPhoto, takeClientNearby, clientKey, status };
