const { isAnatolian, sideOf } = require('../utils/side');
test.each([
  ['Moda', 40.9840, 29.0260, true], ['Üsküdar iskele', 41.0260, 29.0150, true],
  ['Kuzguncuk', 41.0360, 29.0300, true], ['Ataşehir', 40.9920, 29.1240, true],
  ['Tuzla', 40.8160, 29.3010, true],
  ['Beşiktaş iskele', 41.0420, 29.0070, false], ['Bebek', 41.0770, 29.0430, false],
  ['Taksim', 41.0370, 28.9850, false], ['Ankara', 39.9334, 32.8597, false],
])('%s', (_n, lat, lng, want) => expect(isAnatolian(lat, lng)).toBe(want));
test('sideOf names district', () => expect(sideOf(40.9840, 29.0260).ilce).toBe('Kadıköy'));
