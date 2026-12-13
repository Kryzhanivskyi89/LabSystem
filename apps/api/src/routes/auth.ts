import { Router } from 'express';
import { loginSchema } from '@lab/contracts';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { LoginAttempt } from '../models/LoginAttempt.js';
import { profile, verifyPassword } from '../services/users.js';
import {
  clearSession,
  issueCsrf,
  mac,
  randomToken,
  SESSION_MS,
  sessionToken,
  setSession,
} from '../services/security.js';
import type { AuthConfig } from '../services/security.js';
import { currentProfile, csrfGuard, reject, requireAuth } from '../middleware/auth.js';
export function authRouter(c: AuthConfig) {
  const router = Router();
  router.get('/csrf', (req, res) => {
    if (req.get('Origin') && req.get('Origin') !== c.origin) {
      reject(res, 403, 'FORBIDDEN', 'Недозволене джерело запиту.');
      return;
    }
    res.json({ csrfToken: issueCsrf(req, res, c) });
  });
  router.post('/login', csrfGuard(c), async (req, res) => {
    // Спільний для екземплярів API ліміт, без зберігання IP у відкритому вигляді.
    const windowMs = 15 * 60 * 1000,
      bucket = Math.floor(Date.now() / windowMs);
    const key = mac(
      c.secret,
      'login-limit',
      `${req.ip ?? req.socket.remoteAddress ?? 'unknown'}:${bucket}`,
    );
    const update = {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date((bucket + 2) * windowMs) },
    };
    let attempt;
    try {
      attempt = await LoginAttempt.findOneAndUpdate({ key }, update, {
        upsert: true,
        returnDocument: 'after',
        setDefaultsOnInsert: false,
      });
    } catch (e) {
      if (typeof e !== 'object' || e === null || !('code' in e) || e.code !== 11000) throw e;
      attempt = await LoginAttempt.findOneAndUpdate(
        { key },
        { $inc: { count: 1 } },
        { returnDocument: 'after' },
      );
    }
    if (!attempt || attempt.count > 15) {
      res.set('Retry-After', String(Math.ceil(((bucket + 1) * windowMs - Date.now()) / 1000)));
      reject(res, 429, 'RATE_LIMITED', 'Забагато спроб входу. Спробуйте пізніше.');
      return;
    }
    const input = loginSchema.safeParse(req.body);
    if (!input.success) {
      reject(res, 422, 'VALIDATION_ERROR', 'Вкажіть коректний логін і пароль.');
      return;
    }
    const user = await User.findOne({ login: input.data.login }).select('+passwordHash');
    const valid = await verifyPassword(input.data.password, user?.passwordHash);
    if (!user || !user.isActive || !valid) {
      reject(res, 401, 'INVALID_CREDENTIALS', 'Неправильний логін або пароль');
      return;
    }
    const token = randomToken();
    await Session.create({
      tokenHash: mac(c.secret, 'session', token),
      userId: user._id,
      authVersion: user.authVersion,
      expiresAt: new Date(Date.now() + SESSION_MS),
    });
    const old = sessionToken(req, c);
    if (old) await Session.deleteOne({ tokenHash: mac(c.secret, 'session', old) });
    setSession(res, c, token);
    res.json(profile(user));
  });
  router.get('/me', requireAuth(c), (_req, res) => {
    res.json(currentProfile(res));
  });
  router.post('/logout', requireAuth(c), csrfGuard(c), async (_req, res) => {
    await Session.deleteOne({ _id: res.locals.sessionId });
    clearSession(res, c);
    res.sendStatus(204);
  });
  return router;
}
