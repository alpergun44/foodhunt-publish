/**
 * FoodHunt — Anadolu yakası kapısı
 * Bir koordinatın hangi yakada (avrupa/anadolu) ve hangi ilçede olduğunu bulur.
 */
const { ISTANBUL_DISTRICTS } = require('../config/istanbul');
const { distanceKm } = require('./geo');

// Boğaz hattı (güneyden kuzeye) — bunun batısı Avrupa
const BOSPHORUS = [
  [40.995, 28.985], [41.025, 29.005], [41.045, 29.020],
  [41.085, 29.055], [41.120, 29.075], [41.200, 29.120],
];

function bosphorusLng(lat) {
  for (let i = 0; i < BOSPHORUS.length - 1; i++) {
    const [la1, ln1] = BOSPHORUS[i];
    const [la2, ln2] = BOSPHORUS[i + 1];
    if (lat >= la1 && lat <= la2) return ln1 + ((lat - la1) / (la2 - la1)) * (ln2 - ln1);
  }
  return null;
}

function sideOf(lat, lng) {
  const none = { side: null, ilce: null };
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) return none;

  let best = null;
  let bestD = Infinity;
  for (const d of ISTANBUL_DISTRICTS) {
    const km = distanceKm(lat, lng, d.lat, d.lng);
    if (km < bestD) { bestD = km; best = d; }
  }
  if (!best || bestD > best.cover + 2) return none;

  // Boğaz kıyısı koruması: hat'ın batısındaki nokta Avrupa'dır
  if (lat >= 40.99 && lat <= 41.20) {
    const bl = bosphorusLng(lat);
    if (bl !== null && lng < bl) {
      const eu = ISTANBUL_DISTRICTS
        .filter(d => d.side === 'avrupa')
        .map(d => ({ d, km: distanceKm(lat, lng, d.lat, d.lng) }))
        .sort((a, b) => a.km - b.km)[0];
      return { side: 'avrupa', ilce: eu.d.ilce };
    }
  }
  return { side: best.side, ilce: best.ilce };
}

function isAnatolian(lat, lng) {
  return sideOf(lat, lng).side === 'anadolu';
}

module.exports = { sideOf, isAnatolian };
