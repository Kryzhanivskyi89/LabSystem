import type { RequestHandler, Response } from 'express';
import { hasPermission } from '@lab/contracts';
import type { Permission, Profile } from '@lab/contracts';
import type { AuthConfig } from '../services/security.js';
import { checkCsrf, mac, sessionToken } from '../services/security.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { profile } from '../services/users.js';
export function reject(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ code, message });
}
export const unauthorized = (res: Response) =>
  reject(res, 401, 'UNAUTHENTICATED', 'Потрібно увійти в систему.');
export function csrfGuard(c: AuthConfig): RequestHandler {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || checkCsrf(req, c)) next();
    else reject(res, 403, 'CSRF_INVALID', 'Не вдалося підтвердити запит. Оновіть сторінку.');
  };
}
export function requireAuth(c: AuthConfig): RequestHandler {
  return async (req, res, next) => {
    const token = sessionToken(req, c);
    if (!token) {
      unauthorized(res);
      return;
    }
    const session = await Session.findOne({
      tokenHash: mac(c.secret, 'session', token),
      expiresAt: { $gt: new Date() },
    });
    if (!session) {
      unauthorized(res);
      return;
    }
    const user = await User.findOne({
      _id: session.userId,
      isActive: true,
      authVersion: session.authVersion,
    });
    if (!user) {
      unauthorized(res);
      return;
    }
    res.locals.profile = profile(user);
    res.locals.sessionId = session._id;
    next();
  };
}
export const currentProfile = (res: Response) => res.locals.profile as Profile;
export function requirePermission(permission: Permission): RequestHandler {
  return (_req, res, next) => {
    const p = res.locals.profile as Profile | undefined;
    if (!p) {
      unauthorized(res);
      return;
    }
    if (!hasPermission(p.role, permission)) {
      reject(res, 403, 'FORBIDDEN', 'Недостатньо прав для цієї дії.');
      return;
    }
    next();
  };
}
