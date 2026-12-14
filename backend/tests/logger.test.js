/**
 * Request logger — koordinatlar loglanmaz
 */
const fs = require('fs');
const { EventEmitter } = require('events');
const logger = require('../utils/logger');

describe('redactUrl', () => {
  test('drops lat/lng (any case/alias) and keeps other query params', () => {
    expect(logger.redactUrl('/api/nearby?lat=40.98761&lng=29.02581&radius=2000&limit=32'))
      .toBe('/api/nearby?radius=2000&limit=32');
    expect(logger.redactUrl('/api/nearby/areas?Lat=1&LNG=2&latitude=3&longitude=4'))
      .toBe('/api/nearby/areas');
    expect(logger.redactUrl('/api/health')).toBe('/api/health');
    expect(logger.redactUrl('/api/places/photo/places%2Fa%2Fphotos%2Fb?w=800'))
      .toBe('/api/places/photo/places%2Fa%2Fphotos%2Fb?w=800');
  });
});

describe('requestMiddleware', () => {
  test('logged line contains no coordinates', () => {
    const lines = [];
    const logSpy = jest.spyOn(console, 'log').mockImplementation(l => lines.push(l));
    const fsSpy = jest.spyOn(fs, 'appendFile').mockImplementation(() => {});
    try {
      const req = { method: 'GET', originalUrl: '/api/nearby?lat=40.98761&lng=29.02581&radius=2000', ip: '1.2.3.4', get: () => 'ua' };
      const res = new EventEmitter();
      res.statusCode = 200;
      logger.requestMiddleware(req, res, () => {});
      res.emit('finish');
      expect(lines).toHaveLength(1);
      expect(lines[0]).not.toMatch(/40\.98|29\.02|lat=|lng=/);
      expect(JSON.parse(lines[0]).url).toBe('/api/nearby?radius=2000');
    } finally { logSpy.mockRestore(); fsSpy.mockRestore(); }
  });
});
