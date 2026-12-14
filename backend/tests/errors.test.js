const mockWarn = jest.fn(), mockError = jest.fn();
jest.mock('../utils/logger', () => {
  const real = jest.requireActual('../utils/logger');
  return { warn: (...a) => mockWarn(...a), error: (...a) => mockError(...a), info: jest.fn(), debug: jest.fn(), redactUrl: real.redactUrl };
});
const mockCapture = jest.fn();
jest.mock('@sentry/node', () => ({ isInitialized: () => true, captureException: (...a) => mockCapture(...a) }), { virtual: true });
const { errorHandler, AppError } = require('../utils/errors');

const req = { originalUrl: '/api/nearby?lat=40.98712&lng=29.03621&radius=2000', method: 'GET' };
const res = () => ({ status() { return this; }, json() { return this; } });

test('operasyonel hata kaydında koordinat yok', () => {
  errorHandler(new AppError('x', 400, 'X'), req, res(), () => {});
  const logged = JSON.stringify(mockWarn.mock.calls);
  expect(logged).not.toMatch(/40\.98712|29\.03621/);
  expect(logged).toContain('radius=2000');
});

test('beklenmeyen hata: log ve Sentry koordinat içermez', () => {
  errorHandler(new Error('boom'), req, res(), () => {});
  const all = JSON.stringify([mockError.mock.calls, mockCapture.mock.calls]);
  expect(all).not.toMatch(/40\.98712|29\.03621/);
  expect(mockCapture).toHaveBeenCalled();
});
