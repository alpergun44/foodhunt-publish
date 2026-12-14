/**
 * FoodHunt — Anadolu yakası kapısı
 * Bir koordinatın hangi yakada (avrupa/anadolu) ve hangi ilçede olduğunu bulur.
 *
 * 1) Kaba Anadolu yakası çokgeni (il sınırı: Kocaeli tarafı; denizde bol pay) — içinde değilse Anadolu değil.
 * 2) Boğaz bandında (40.995–41.26 enlem) yaka hat ile belirlenir: doğusu Anadolu, batısı Avrupa.
 * 3) İlçe: o yakadaki en yakın ilçe (mesafe − cover; büyük kırsal ilçeler kendiliğinden pay alır).
 */
const { ISTANBUL_DISTRICTS } = require('../config/istanbul');
const { distanceKm } = require('./geo');

// Boğaz orta hattı (güneyden kuzeye) [lat, lng] — batısı Avrupa, doğusu Anadolu
const BOSPHORUS = [
  [40.995, 28.985], [41.025, 29.005], [41.040, 29.020], [41.047, 29.035],
  [41.060, 29.048], [41.072, 29.052], [41.080, 29.058], [41.085, 29.061],
  [41.100, 29.063], [41.120, 29.080], [41.140, 29.075], [41.160, 29.072],
  [41.175, 29.078], [41.200, 29.100], [41.260, 29.130],
];
const BAND_MIN = BOSPHORUS[0][0];
const BAND_MAX = BOSPHORUS[BOSPHORUS.length - 1][0];

// Kaba İstanbul Anadolu yakası çokgeni [lat, lng]. Batı kenarı Boğaz'ın batısında kalır;
// yaka ayrımını bant içinde Boğaz hattı yapar. Doğu kenarı Kocaeli (Gebze/Darıca/Kandıra) sınırı.
const ANATOLIA = [
  [40.995, 28.985], [40.960, 28.990], [40.840, 29.040], [40.830, 29.160],
  [40.780, 29.300], [40.790, 29.370], [40.860, 29.380], [40.930, 29.400],
  [41.000, 29.500], [41.020, 29.700], [41.060, 29.900], [41.160, 29.970],
  [41.200, 29.850], [41.220, 29.600], [41.270, 29.300], [41.260, 29.120],
  [41.260, 29.000],
];

function bosphorusLng(lat) {
  for (let i = 0; i < BOSPHORUS.length - 1; i++) {
    const [la1, ln1] = BOSPHORUS[i];
    const [la2, ln2] = BOSPHORUS[i + 1];
    if (lat >= la1 && lat <= la2) return ln1 + ((lat - la1) / (la2 - la1)) * (ln2 - ln1);
  }
  return null;
}

function inPolygon(lat, lng, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** O yakadaki en yakın ilçe; skor = mesafe − cover. */
function nearest(lat, lng, side) {
  let best = null;
  let bestS = Infinity;
  for (const d of ISTANBUL_DISTRICTS) {
    if (d.side !== side) continue;
    const s = distanceKm(lat, lng, d.lat, d.lng) - d.cover;
    if (s < bestS) { bestS = s; best = d; }
  }
  return { d: best, slack: bestS };
}

function sideOf(lat, lng) {
  const none = { side: null, ilce: null };
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) return none;

  if (inPolygon(lat, lng, ANATOLIA)) {
    const inBand = lat >= BAND_MIN && lat <= BAND_MAX;
    const bl = inBand ? bosphorusLng(lat) : null;
    const side = bl !== null && lng < bl ? 'avrupa' : 'anadolu';
    return { side, ilce: nearest(lat, lng, side).d.ilce };
  }

  // Çokgen dışı: yalnızca Avrupa yakası ilçeleri (merkezden cover + 2 km)
  const eu = nearest(lat, lng, 'avrupa');
  if (!eu.d || eu.slack > 2) return none;
  return { side: 'avrupa', ilce: eu.d.ilce };
}

function isAnatolian(lat, lng) {
  return sideOf(lat, lng).side === 'anadolu';
}

module.exports = { sideOf, isAnatolian };
