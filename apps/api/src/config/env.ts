import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from 'node:process';
import type { AuthConfig } from '../services/security.js';
const envFile = fileURLToPath(new URL('../../../../.env', import.meta.url));
if (process.env.NODE_ENV !== 'production' && existsSync(envFile)) loadEnvFile(envFile);
const port = Number(process.env.PORT ?? '4000');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Некоректний порт API.');
const production = process.env.NODE_ENV === 'production';
export const config = { port, production, mongoUri: process.env.MONGODB_URI?.trim() ?? '' };
export function authConfig(): AuthConfig {
  const origin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173';
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new Error('Некоректна APP_ORIGIN.');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    url.origin !== origin ||
    (production
      ? url.protocol !== 'https:'
      : url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
  )
    throw new Error(
      'APP_ORIGIN має бути точною HTTPS-адресою або локальною HTTP-адресою для розробки.',
    );
  const secret = process.env.SESSION_SECRET ?? '';
  if (Buffer.byteLength(secret) < 32)
    throw new Error('Задайте SESSION_SECRET (щонайменше 32 випадкові байти).');
  // За замовчуванням не довіряємо X-Forwarded-For; IP/CIDR довірених проксі задає оператор після перевірки хостингу.
  const trustProxy = process.env.TRUST_PROXY_CIDRS?.split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  return {
    origin,
    secret,
    secure: url.protocol === 'https:',
    trustProxy: trustProxy?.length ? trustProxy : undefined,
  };
}
