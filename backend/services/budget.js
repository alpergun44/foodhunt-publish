/**
 * FoodHunt — Places günlük bütçe koruması
 *
 * Google'a giden Nearby ve Photo çağrılarını günlük sayar; kapak dolunca take() false döner.
 * Sayaçlar Europe/Istanbul gece yarısında sıfırlanır (UTC+3 sabit, yaz saati yok).
 * Sayaçlar bellektedir: süreç yeniden başlarsa sıfırlanır (kasıtlı, basit koruma).
 *
 * Env: PLACES_DAILY_MAX_CALLS (300), PLACES_DAILY_MAX_PHOTOS (3000), PLACES_DAILY_MAX_PHOTOS_PER_CLIENT (200)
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
const MAX_CLIENTS = 50000; // harita sınırı; gün dönümünde de sıfırlanır
const perClient = new Map();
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

/** İstemci başına günlük foto hakkı tüket. @param {string} clientId (ör. req.ip) @returns {boolean} */
function takeClientPhoto(clientId) {
  rollover();
  const id = String(clientId || 'unknown');
  const n = perClient.get(id) || 0;
  if (n >= MAX_PER_CLIENT) return false;
  if (n === 0 && perClient.size >= MAX_CLIENTS) return false; // bellek koruması
  perClient.set(id, n + 1);
  return true;
}

function status() {
  rollover();
  return {
    nearby: { used: used.nearby, max: MAX.nearby },
    photo: { used: used.photo, max: MAX.photo },
  };
}

module.exports = { take, takeClientPhoto, status };
