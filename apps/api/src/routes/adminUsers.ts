import { Router } from 'express';
import { idSchema, userPatchSchema, passwordChangeSchema } from '@lab/contracts';
import { User } from '../models/User.js';
import {
  currentProfile,
  csrfGuard,
  reject,
  requireAuth,
  requirePermission,
} from '../middleware/auth.js';
import { replacePassword, revokeSessions, userSummary } from '../services/users.js';
import type { AuthConfig } from '../services/security.js';
export function adminUsersRouter(c: AuthConfig) {
  const router = Router();
  router.use(requireAuth(c), requirePermission('users.manage'), csrfGuard(c));
  router.get('/', async (_req, res) => {
    const users = await User.find().sort({ login: 1 });
    res.json(users.map(userSummary));
  });
  router.patch('/:id', async (req, res) => {
    const id = idSchema.safeParse(req.params.id),
      parsed = userPatchSchema.safeParse(req.body);
    if (!id.success || !parsed.success) {
      reject(res, 422, 'VALIDATION_ERROR', 'Некоректні параметри облікового запису.');
      return;
    }
    const target = await User.findById(id.data);
    if (!target) {
      reject(res, 404, 'NOT_FOUND', 'Обліковий запис не знайдено.');
      return;
    }
    const changes = parsed.data;
    const changed =
      (changes.role !== undefined && changes.role !== target.role) ||
      (changes.isActive !== undefined && changes.isActive !== target.isActive);
    if (!changed) {
      res.json(userSummary(target));
      return;
    }
    if (id.data === currentProfile(res).id) {
      reject(res, 403, 'FORBIDDEN', 'Не можна змінити власну роль або заблокувати себе.');
      return;
    }
    const updated = await User.findOneAndUpdate(
      { _id: id.data, authVersion: target.authVersion },
      { $set: changes, $inc: { authVersion: 1 } },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) {
      reject(res, 409, 'VERSION_CONFLICT', 'Обліковий запис змінився. Оновіть сторінку.');
      return;
    }
    await revokeSessions(id.data);
    res.json(userSummary(updated));
  });
  router.put('/:id/password', async (req, res) => {
    const id = idSchema.safeParse(req.params.id),
      parsed = passwordChangeSchema.safeParse(req.body);
    if (!id.success || !parsed.success) {
      reject(res, 422, 'VALIDATION_ERROR', 'Пароль: від 12 символів, не більше 72 байтів UTF-8.');
      return;
    }
    if (!(await replacePassword(id.data, parsed.data.password))) {
      reject(res, 404, 'NOT_FOUND', 'Обліковий запис не знайдено.');
      return;
    }
    res.sendStatus(204);
  });
  return router;
}
