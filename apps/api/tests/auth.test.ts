import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { hashPassword, verifyPassword } from '../src/services/users.js';
import { mac, randomToken, same } from '../src/services/security.js';
test('Паролі: хеш із сіллю, пробіли і регістр не змінюються', async () => {
  const password = '  ' + randomBytes(16).toString('hex') + ' ';
  const a = await hashPassword(password),
    b = await hashPassword(password);
  assert.notEqual(a, b);
  assert.notEqual(a, password);
  assert.equal(await verifyPassword(password, a), true);
  assert.equal(await verifyPassword(password.trim(), a), false);
});
test('HTTP: CSRF, неавтентифіковані запити, cookie, no-store', async () => {
  const origin = 'http://127.0.0.1:5173';
  const secret = randomBytes(32).toString('hex');
  const server = createApp(() => true, { origin, secret, secure: false }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  try {
    let response = await fetch(`${base}/auth/me`);
    assert.equal(response.status, 401);
    response = await fetch(`${base}/admin/users`);
    assert.equal(response.status, 401);
    response = await fetch(`${base}/admin/requests/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'all' }),
    });
    assert.equal(response.status, 401);
    response = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(response.status, 403);
    response = await fetch(`${base}/auth/csrf`, {
      headers: { Origin: 'https://untrusted.example' },
    });
    assert.equal(response.status, 403);
    response = await fetch(`${base}/auth/csrf`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const cookie = response.headers.get('set-cookie') ?? '';
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.match(cookie, /Path=\//i);
    assert.doesNotMatch(cookie, /Domain=/i);
    const { csrfToken } = (await response.json()) as { csrfToken: string };
    response = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: {
        Origin: 'https://untrusted.example',
        'X-CSRF-Token': csrfToken,
        Cookie: cookie.split(';')[0] ?? '',
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    assert.equal(response.status, 403);
    assert.equal(
      same(mac(secret, 'session', randomToken()), mac(secret, 'session', randomToken())),
      false,
    );
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  }
});
