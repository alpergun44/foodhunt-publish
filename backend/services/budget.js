/**
 * FoodHunt — Places günlük bütçe koruması
 *
 * Google'a giden Nearby ve Photo çağrılarını günlük sayar; kapak dolunca take() false döner.
 * Sayaçlar Europe/Istanbul gece yarısında sıfırlanır (UTC+3 sabit, yaz saati yok).
 * Sayaçlar bellektedir: süreç yeniden başlarsa sıfırlanır (kasıtlı, basit koruma).
 *
 * Env: PLACES_DAILY_MAX_CALLS (varsayılan 300), PLACES_DAILY_MAX_PHOTOS (varsayılan 3000)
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

function status() {
  rollover();
  return {
    nearby: { used: used.nearby, max: MAX.nearby },
    photo: { used: used.photo, max: MAX.photo },
  };
}

module.exports = { take, status };
