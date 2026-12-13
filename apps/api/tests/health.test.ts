import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';

test('HTTP: готовність, відсутність кешу, JSON 404', async () => {
  let ready = false;
  const server = createApp(() => ready).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    let r = await fetch(`${base}/api/health`);
    assert.equal(r.status, 503);
    assert.deepEqual(await r.json(), { status: 'unavailable' });
    assert.equal(r.headers.get('cache-control'), 'private, no-store');
    ready = true;
    r = await fetch(`${base}/api/health`);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { status: 'ok' });
    r = await fetch(`${base}/api/unknown`);
    assert.equal(r.status, 404);
    assert.deepEqual(await r.json(), { code: 'NOT_FOUND', message: 'Маршрут не знайдено.' });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  }
});
