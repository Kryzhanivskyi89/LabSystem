import { test } from 'node:test';
import assert from 'node:assert/strict';
import { healthSchema } from '../dist/index.js';
test('Контракт готовності приймає лише погоджені значення', () => {
  assert.equal(healthSchema.parse({ status: 'ok' }).status, 'ok');
  assert.equal(healthSchema.parse({ status: 'unavailable' }).status, 'unavailable');
  assert.equal(healthSchema.safeParse({ status: 'other' }).success, false);
  assert.equal(healthSchema.safeParse({ status: 'ok', uri: 'fake' }).success, false);
});
