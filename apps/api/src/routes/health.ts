import { Router } from 'express';
import { healthSchema } from '@lab/contracts';
export function healthRouter(isReady: () => boolean) {
  const router = Router();
  router.get('/health', (_req, res) => {
    const ready = isReady();
    res
      .status(ready ? 200 : 503)
      .json(healthSchema.parse({ status: ready ? 'ok' : 'unavailable' }));
  });
  return router;
}
