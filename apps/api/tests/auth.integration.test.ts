import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { initialUsers, initializeUsers } from '../src/services/users.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { LoginAttempt } from '../src/models/LoginAttempt.js';
const uri = process.env.AUTH_TEST_MONGODB_URI;
// Не використовує MONGODB_URI. Створює й видаляє лише нову випадково названу тестову БД.
test(
  'MongoDB: три ролі, повторна ініціалізація, блокування, пароль, вихід, TTL',
  { skip: !uri, timeout: 120000 },
  async () => {
    const dbName = `lab_auth_test_${randomBytes(10).toString('hex')}`;
    let connected = false;
    let server: Server | undefined;
    try {
      await mongoose.connect(uri!, { dbName, serverSelectionTimeoutMS: 10000 });
      connected = true;
      await Promise.all([User.init(), Session.init(), LoginAttempt.init()]);
      const passwords = new Map<string, string>(
        initialUsers.map((u) => [u.login, randomBytes(24).toString('hex')]),
      );
      assert.equal(await initializeUsers(passwords), 3);
      const before = await User.findOne({ login: 'lab_worker' }).select('+passwordHash');
      assert.equal(
        await initializeUsers(
          new Map(initialUsers.map((u) => [u.login, randomBytes(24).toString('hex')])),
        ),
        0,
      );
      assert.equal(
        (await User.findOne({ login: 'lab_worker' }).select('+passwordHash'))?.passwordHash,
        before?.passwordHash,
      );
      const origin = 'http://127.0.0.1:5173';
      server = createApp(() => true, {
        origin,
        secret: randomBytes(32).toString('hex'),
        secure: false,
      }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
      function client() {
        const cookies = new Map<string, string>();
        return async (path: string, method = 'GET', body?: unknown) => {
          const req = async (p: string, m: string, b?: unknown, csrf?: string) => {
            const headers: Record<string, string> = {
              Origin: origin,
              Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
            };
            if (csrf) headers['X-CSRF-Token'] = csrf;
            if (b !== undefined) headers['Content-Type'] = 'application/json';
            const r = await fetch(base + p, {
              method: m,
              headers,
              body: b === undefined ? undefined : JSON.stringify(b),
            });
            for (const line of r.headers.getSetCookie()) {
              const pair = line.split(';')[0]!;
              const at = pair.indexOf('=');
              const k = pair.slice(0, at),
                v = pair.slice(at + 1);
              if (v) cookies.set(k, v);
              else cookies.delete(k);
            }
            return r;
          };
          if (method === 'GET') return req(path, method);
          const token = await req('/auth/csrf', 'GET');
          assert.equal(token.status, 200);
          const { csrfToken } = (await token.json()) as { csrfToken: string };
          return req(path, method, body, csrfToken);
        };
      }
      const admin = client(),
        worker = client(),
        viewer = client();
      for (const [c, entry] of [
        [admin, initialUsers[0]],
        [worker, initialUsers[1]],
        [viewer, initialUsers[2]],
      ] as const) {
        const r = await c('/auth/login', 'POST', {
          login: entry.login,
          password: passwords.get(entry.login),
        });
        assert.equal(r.status, 200);
        const sid = r.headers.getSetCookie().find((s) => s.startsWith('lab_sid=')) ?? '';
        assert.match(sid, /HttpOnly/i);
        assert.match(sid, /SameSite=Lax/i);
        assert.match(sid, /Path=\//i);
        assert.doesNotMatch(sid, /Domain=/i);
        const p = (await r.json()) as { role: string; passwordHash?: string; password?: string };
        assert.equal(p.role, entry.role);
        assert.equal(p.passwordHash, undefined);
        assert.equal(p.password, undefined);
        assert.equal((await c('/auth/me')).status, 200);
      }
      assert.equal((await viewer('/admin/users')).status, 403);
      assert.equal((await worker('/admin/users')).status, 403);
      const list = await admin('/admin/users');
      assert.equal(list.status, 200);
      const users = (await list.json()) as { id: string; login: string; passwordHash?: string }[];
      assert.equal(users.length, 3);
      assert.ok(users.every((u) => !('passwordHash' in u)));
      const workerId = users.find((u) => u.login === 'lab_worker')!.id;
      assert.equal(
        (await viewer(`/admin/users/${workerId}`, 'PATCH', { role: 'admin' })).status,
        403,
      );
      assert.equal(
        (
          await client()('/auth/login', 'POST', {
            login: 'lab_viewer',
            password: passwords.get('lab_viewer'),
            role: 'admin',
          })
        ).status,
        422,
      );
      assert.equal(
        (
          await client()('/auth/login', 'POST', {
            login: 'lab_viewer@example.test',
            password: passwords.get('lab_viewer'),
          })
        ).status,
        422,
      );
      assert.equal(
        (
          await client()('/auth/login', 'POST', {
            login: 'unknown',
            password: 'not-a-real-password',
          })
        ).status,
        401,
      );
      assert.equal(
        (await admin(`/admin/users/${workerId}`, 'PATCH', { isActive: false })).status,
        200,
      );
      assert.equal((await worker('/auth/me')).status, 401);
      assert.equal(await initializeUsers(passwords), 0);
      assert.equal((await User.findById(workerId))?.isActive, false);
      assert.equal(
        (
          await worker('/auth/login', 'POST', {
            login: 'lab_worker',
            password: passwords.get('lab_worker'),
          })
        ).status,
        401,
      );
      assert.equal(
        (await admin(`/admin/users/${workerId}`, 'PATCH', { isActive: true })).status,
        200,
      );
      assert.equal(
        (
          await worker('/auth/login', 'POST', {
            login: 'lab_worker',
            password: passwords.get('lab_worker'),
          })
        ).status,
        200,
      );
      const replacement = randomBytes(24).toString('hex');
      assert.equal(
        (await admin(`/admin/users/${workerId}/password`, 'PUT', { password: replacement })).status,
        204,
      );
      assert.equal((await worker('/auth/me')).status, 401);
      assert.equal(
        (await worker('/auth/login', 'POST', { login: 'lab_worker', password: replacement }))
          .status,
        200,
      );
      assert.equal((await worker('/auth/logout', 'POST')).status, 204);
      assert.equal((await worker('/auth/me')).status, 401);
      await Session.updateMany(
        { userId: users.find((u) => u.login === 'lab_viewer')!.id },
        { $set: { expiresAt: new Date(Date.now() - 1000) } },
      );
      assert.equal((await viewer('/auth/me')).status, 401);
      assert.equal((await admin('/auth/logout', 'POST')).status, 204);
      assert.equal((await admin('/auth/me')).status, 401);
    } finally {
      try {
        if (server)
          await new Promise<void>((resolve, reject) =>
            server!.close((e) => (e ? reject(e) : resolve())),
          );
        if (connected && mongoose.connection.name === dbName)
          await mongoose.connection.dropDatabase();
      } finally {
        await mongoose.disconnect();
      }
    }
  },
);
