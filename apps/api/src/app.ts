import express from 'express';
import { exportRouter } from './routes/export.js';
import { catalogRouter, requestsRouter } from './routes/requests.js';
import type { ErrorRequestHandler } from 'express';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { adminUsersRouter } from './routes/adminUsers.js';
import { csrfGuard, reject, requireAuth } from './middleware/auth.js';
import type { AuthConfig } from './services/security.js';
export function createApp(isReady: () => boolean, auth?: AuthConfig) {
  const app = express();
  app.disable('x-powered-by');
  if (auth?.trustProxy) app.set('trust proxy', auth.trustProxy);
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use('/api', healthRouter(isReady));
  if (auth) {
    app.use('/api', (_req, res, next) => {
      if (isReady()) next();
      else reject(res, 503, 'UNAVAILABLE', 'Сервіс тимчасово недоступний.');
    });
    app.use('/api', express.json({ limit: '1mb', strict: true }));
    app.use('/api/auth', authRouter(auth));
    app.use('/api/admin/users', adminUsersRouter(auth));
    // Єдина серверна перевірка сесії та CSRF для всіх маршрутів запитів.
    app.use('/api', requireAuth(auth), csrfGuard(auth));
    app.use('/api/catalog', catalogRouter);
    app.use('/api/requests', requestsRouter);
    app.use('/api/admin/requests/export', exportRouter);
  }
  app.use((_req, res) => {
    reject(res, 404, 'NOT_FOUND', 'Маршрут не знайдено.');
  });
  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (error?.type === 'entity.too.large') {
      reject(res, 413, 'PAYLOAD_TOO_LARGE', 'Завеликий запит.');
      return;
    }
    if (error?.type === 'entity.parse.failed') {
      reject(res, 422, 'VALIDATION_ERROR', 'Некоректний JSON.');
      return;
    }
    reject(
      res,
      isReady() ? 500 : 503,
      isReady() ? 'INTERNAL_ERROR' : 'UNAVAILABLE',
      isReady() ? 'Внутрішня помилка сервера.' : 'Сервіс тимчасово недоступний.',
    );
  };
  app.use(onError);
  return app;
}
