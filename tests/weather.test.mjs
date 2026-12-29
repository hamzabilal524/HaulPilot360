import test from 'node:test';
import assert from 'node:assert/strict';
import { hasValidWeatherCoordinates } from '../server/weather.ts';

test('accepts valid GPS coordinates', () => {
  assert.equal(hasValidWeatherCoordinates('32.7767', '-96.7970'), true);
});

test('accepts coordinate boundaries', () => {
  assert.equal(hasValidWeatherCoordinates('-90', '-180'), true);
  assert.equal(hasValidWeatherCoordinates('90', '180'), true);
});

test('rejects empty or whitespace coordinates', () => {
  assert.equal(hasValidWeatherCoordinates('', '0'), false);
  assert.equal(hasValidWeatherCoordinates('   ', '0'), false);
  assert.equal(hasValidWeatherCoordinates('0', ''), false);
});

test('rejects malformed and non-finite coordinates', () => {
  assert.equal(hasValidWeatherCoordinates('abc', '0'), false);
  assert.equal(hasValidWeatherCoordinates('NaN', '0'), false);
  assert.equal(hasValidWeatherCoordinates('Infinity', '0'), false);
});

test('rejects coordinates outside valid ranges', () => {
  assert.equal(hasValidWeatherCoordinates('90.1', '0'), false);
  assert.equal(hasValidWeatherCoordinates('-90.1', '0'), false);
  assert.equal(hasValidWeatherCoordinates('0', '180.1'), false);
  assert.equal(hasValidWeatherCoordinates('0', '-180.1'), false);
});

test('rejects non-string and array inputs', () => {
  assert.equal(hasValidWeatherCoordinates(32, '-96'), false);
  assert.equal(hasValidWeatherCoordinates(['32'], '-96'), false);
});