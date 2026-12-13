import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportRequestSchema, exportBundleSchema } from '../dist/index.js';
test('Експорт: дозволені режими, сувора перевірка параметрів', () => {
  const id = '000000000000000000000001';
  for (const p of [
    { mode: 'all' },
    { mode: 'ids', ids: [id] },
    { mode: 'filter', filter: { year: 2027 } },
  ])
    assert.ok(exportRequestSchema.safeParse(p).success);
  for (const p of [
    { mode: 'all', projection: {} },
    { mode: 'ids', ids: [] },
    { mode: 'ids', ids: [id, id] },
    { mode: 'ids', ids: ['wrong'] },
    { mode: 'filter', filter: { $where: 'test' } },
  ])
    assert.equal(exportRequestSchema.safeParse(p).success, false);
  const empty = {
    schemaVersion: 2,
    exportedAt: '2026-12-12T12:00:00.000Z',
    count: 0,
    catalogs: [],
    requests: [],
  };
  assert.ok(exportBundleSchema.safeParse(empty).success);
  assert.equal(exportBundleSchema.safeParse({ ...empty, count: 1 }).success, false);
});
