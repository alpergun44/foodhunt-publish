/**
 * FoodHunt — coğrafi yardımcılar
 */

/** Haversine — km */
function distanceKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some(v => typeof v !== 'number' || Number.isNaN(v))) return null;
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Kaba geohash — ~1.1 km hücre (3 ondalık) veya ~110 m (4 ondalık).
 * Cache anahtarı için yeterli; gerçek geohash kütüphanesine gerek yok.
 */
function cellKey(lat, lng, precision = 3) {
  return `${lat.toFixed(precision)},${lng.toFixed(precision)}`;
}

/** Bir merkez etrafında, verilen yarıçapı (km) kaplayan tarama noktaları (altıgen ızgara) */
function gridPoints(centerLat, centerLng, coverKm, stepKm) {
  const pts = [];
  const latStep = stepKm / 111;
  const lngStep = stepKm / (111 * Math.cos(centerLat * Math.PI / 180));
  const n = Math.ceil(coverKm / stepKm);
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const lat = centerLat + i * latStep * 0.866;           // satırlar sıkışık
      const lng = centerLng + (j + (i % 2 ? 0.5 : 0)) * lngStep; // kaydırmalı
      if (distanceKm(centerLat, centerLng, lat, lng) <= coverKm) pts.push({ lat, lng });
    }
  }
  return pts;
}

const RADIUS_STEPS = [1000, 2000, 5000, 10000];
/** Yarıçapı (m) en yakın basamağa oturt — önbellek hücreleri paylaşılsın, Google'a keyfî yarıçap gitmesin. */
function snapRadius(m) {
  const n = Number(m);
  if (!Number.isFinite(n)) return 2000;
  return RADIUS_STEPS.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best), RADIUS_STEPS[0]);
}

module.exports = { distanceKm, cellKey, gridPoints, snapRadius, RADIUS_STEPS };
