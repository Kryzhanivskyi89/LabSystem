import { z } from 'zod';

// Спільний контракт перевірки готовності API.
export const healthSchema = z.object({ status: z.enum(['ok', 'unavailable']) }).strict();
export type Health = z.infer<typeof healthSchema>;
export * from './permissions.js';
export * from './auth.js';

export * from './requests.js';
