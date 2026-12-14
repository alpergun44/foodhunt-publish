const { isOpenAt, openNowFresh } = require('../utils/hours');

// İstanbul = UTC+3. 2026-12-14 bir Pazartesi (Google day=1).
const ist = (iso) => new Date(iso + '+03:00');
const weekday = [1, 2, 3, 4, 5].map(day => ({ open: { day, hour: 9, minute: 0 }, close: { day, hour: 22, minute: 0 } }));

describe('isOpenAt', () => {
  test('açılış saatleri içinde açık', () => {
    expect(isOpenAt(weekday, ist('2026-12-14T12:00:00'))).toBe(true);
  });
  test('kapanıştan sonra kapalı (önbellekteki eski "açık" bilgisi geçersiz)', () => {
    expect(isOpenAt(weekday, ist('2026-12-14T22:30:00'))).toBe(false);
  });
  test('kapanış dakikası kapalı sayılır', () => {
    expect(isOpenAt(weekday, ist('2026-12-14T22:00:00'))).toBe(false);
  });
  test('gece yarısını aşan dönem', () => {
    const late = [{ open: { day: 5, hour: 18, minute: 0 }, close: { day: 6, hour: 2, minute: 0 } }];
    expect(isOpenAt(late, ist('2026-12-19T01:30:00'))).toBe(true); // Cumartesi 01:30
    expect(isOpenAt(late, ist('2026-12-19T02:30:00'))).toBe(false);
  });
  test('haftayı aşan dönem (Cumartesi → Pazar)', () => {
    const wrap = [{ open: { day: 6, hour: 20, minute: 0 }, close: { day: 0, hour: 3, minute: 0 } }];
    expect(isOpenAt(wrap, ist('2026-12-20T01:00:00'))).toBe(true); // Pazar 01:00
  });
  test('7/24 (kapanışsız tek dönem) her zaman açık', () => {
    expect(isOpenAt([{ open: { day: 0, hour: 0, minute: 0 } }], ist('2026-12-16T04:00:00'))).toBe(true);
  });
  test('saat bilgisi yoksa null (bilinmiyor)', () => {
    expect(isOpenAt(null, new Date())).toBe(null);
    expect(isOpenAt([], new Date())).toBe(null);
  });
});

describe('openNowFresh', () => {
  const now = ist('2026-12-14T23:00:00');
  test('saatler varsa şimdiki zamana göre hesaplar, önbellekteki is_open yok sayılır', () => {
    expect(openNowFresh({ is_open: true, opening_periods: weekday, last_refreshed_at: ist('2026-12-14T21:00:00').toISOString() }, now)).toBe(false);
  });
  test('saat yoksa 30 dakikadan taze is_open kullanılır', () => {
    expect(openNowFresh({ is_open: true, last_refreshed_at: ist('2026-12-14T22:45:00').toISOString() }, now)).toBe(true);
  });
  test('saat yoksa ve bilgi 30 dakikadan eskiyse bilinmiyor (null)', () => {
    expect(openNowFresh({ is_open: true, last_refreshed_at: ist('2026-12-14T20:00:00').toISOString() }, now)).toBe(null);
  });
});
