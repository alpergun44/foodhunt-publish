const { isAnatolian, sideOf } = require('../utils/side');
test.each([
  ['Moda', 40.9840, 29.0260, true], ['Üsküdar iskele', 41.0260, 29.0150, true],
  ['Kuzguncuk', 41.0360, 29.0300, true], ['Ataşehir', 40.9920, 29.1240, true],
  ['Tuzla', 40.8160, 29.3010, true],
  ['Beşiktaş iskele', 41.0420, 29.0070, false], ['Bebek', 41.0770, 29.0430, false],
  ['Taksim', 41.0370, 28.9850, false], ['Ankara', 39.9334, 32.8597, false],
])('%s', (_n, lat, lng, want) => expect(isAnatolian(lat, lng)).toBe(want));
test('sideOf names district', () => expect(sideOf(40.9840, 29.0260).ilce).toBe('Kadıköy'));

// Boğaz kıyısı iki yönlü + kuzey Boğaz + kırsal Anadolu
test.each([
  ['Kandilli', 41.072, 29.058], ['Anadoluhisarı', 41.083, 29.067], ['Kanlıca', 41.100, 29.067],
  ['Vaniköy', 41.060, 29.060], ['Küçüksu', 41.078, 29.066], ['Anadolu Kavağı', 41.175, 29.088],
  ['Riva', 41.225, 29.215], ['Polonezköy', 41.115, 29.205], ['Ağva', 41.137, 29.852],
])('%s → anadolu', (_n, lat, lng) => expect(sideOf(lat, lng).side).toBe('anadolu'));

test.each([
  ['Bebek', 41.077, 29.043], ['Rumeli Hisarı', 41.085, 29.056], ['Sarıyer merkez', 41.167, 29.050],
  ['Ortaköy', 41.047, 29.026], ['Beşiktaş iskele', 41.042, 29.007], ['Taksim', 41.037, 28.985],
])('%s → avrupa', (_n, lat, lng) => expect(sideOf(lat, lng).side).toBe('avrupa'));

test('Gebze (Kocaeli) Anadolu yakası sayılmaz', () => expect(isAnatolian(40.80, 29.43)).toBe(false));
test('Ankara → null', () => expect(sideOf(39.9334, 32.8597)).toEqual({ side: null, ilce: null }));
test('Kanlıca ve Polonezköy Beykoz, Ağva Şile', () => {
  expect(sideOf(41.100, 29.067).ilce).toBe('Beykoz');
  expect(sideOf(41.115, 29.205).ilce).toBe('Beykoz');
  expect(sideOf(41.137, 29.852).ilce).toBe('Şile');
});
