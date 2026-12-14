/**
 * "Şu an açık mı?" — Google'ın haftalık çalışma saatlerinden istek anında hesaplanır,
 * böylece 6 saatlik önbellekteki eski openNow bilgisi kullanıcıya yansımaz.
 * İstanbul sabit UTC+3 (yaz saati yok).
 */
const IST_OFFSET_MIN = 180;
const WEEK = 7 * 24 * 60;
const FRESH_MS = 30 * 60 * 1000;

const toMin = (p) => (p.day * 24 + (p.hour || 0)) * 60 + (p.minute || 0);

/** @returns {boolean|null} null = saat bilgisi yok */
function isOpenAt(periods, date) {
  if (!Array.isArray(periods) || periods.length === 0) return null;
  const local = new Date(date.getTime() + IST_OFFSET_MIN * 60000);
  const now = (local.getUTCDay() * 24 + local.getUTCHours()) * 60 + local.getUTCMinutes();
  for (const p of periods) {
    if (!p || !p.open) continue;
    if (!p.close) return true; // 7/24
    const o = toMin(p.open);
    let c = toMin(p.close);
    if (c <= o) c += WEEK; // gece yarısını / haftayı aşan dönem
    if ((now >= o && now < c) || (now + WEEK >= o && now + WEEK < c)) return true;
  }
  return false;
}

/** Satırın şu anki açık durumu: saatler varsa onlardan, yoksa yalnızca taze (≤30 dk) openNow. */
function openNowFresh(row, now = new Date()) {
  const byHours = isOpenAt(row.opening_periods, now);
  if (byHours !== null) return byHours;
  const at = Date.parse(row.last_refreshed_at);
  if (typeof row.is_open === 'boolean' && Number.isFinite(at) && now.getTime() - at <= FRESH_MS) return row.is_open;
  return null;
}

module.exports = { isOpenAt, openNowFresh };
