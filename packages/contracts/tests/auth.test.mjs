import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loginSchema,
  newPasswordSchema,
  getPermissions,
  hasPermission,
  userPatchSchema,
  passwordChangeSchema,
} from '../dist/index.js';
test('Вхід: нормалізація логіна, пароль незмінний, зайві ключі заборонено', () => {
  const p = '  Синтетичний-пароль  ';
  assert.deepEqual(loginSchema.parse({ login: ' LAB_WORKER ', password: p }), {
    login: 'lab_worker',
    password: p,
  });
  assert.equal(loginSchema.safeParse({ login: 'worker@example.test', password: p }).success, false);
  assert.equal(
    loginSchema.safeParse({ login: 'lab_worker', password: p, role: 'admin' }).success,
    false,
  );
  assert.equal(newPasswordSchema.safeParse('я'.repeat(37)).success, false);
  assert.equal(passwordChangeSchema.safeParse({ password: p, role: 'admin' }).success, false);
  assert.equal(userPatchSchema.safeParse({ isActive: 'false' }).success, false);
});
test('Матриця: три ролі, viewer лише читання', () => {
  assert.deepEqual(getPermissions('viewer'), ['requests.read']);
  assert.equal(hasPermission('worker', 'requests.create'), true);
  assert.equal(hasPermission('worker', 'users.manage'), false);
  assert.equal(getPermissions('admin').includes('users.manage'), true);
  assert.equal(getPermissions('admin').includes('requests.export'), true);
  assert.equal(getPermissions('worker').includes('requests.pdf'), false);
  assert.equal(hasPermission('worker', 'requests.export'), false);
  assert.equal(hasPermission('viewer', 'requests.export'), false);
  assert.equal(getPermissions('admin').length, 6);
});
