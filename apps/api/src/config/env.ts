import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import type { AuthConfig } from '../services/security.js';

const envFile = fileURLToPath(new URL('../../../../.env', import.meta.url));
if (process.env.NODE_ENV !== 'production' && existsSync(envFile)) loadEnvFile(envFile);

const port = Number(process.env.PORT ?? '4000');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Некоректний порт API.');

const production = process.env.NODE_ENV === 'production';
export const config = { port, production, mongoUri: process.env.MONGODB_URI?.trim() ?? '' };

function readAppOrigin(): URL {
  const raw = process.env.APP_ORIGIN;
  if (raw === undefined) {
    if (!production) return new URL('http://127.0.0.1:5173');
    throw new Error('APP_ORIGIN відсутня в середовищі API. Задайте HTTPS-адресу фронтенду.');
  }

  const value = raw.trim();
  if (!value) throw new Error('APP_ORIGIN задана, але її значення порожнє.');

  const url = URL.parse(value);
  if (!url) throw new Error('Некоректна APP_ORIGIN. Вкажіть повну адресу без лапок.');

  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const localHttp = !production && local && url.protocol === 'http:';
  if (url.protocol !== 'https:' && !localHttp) {
    throw new Error('APP_ORIGIN вимагає HTTPS. HTTP дозволений лише для локальної розробки.');
  }

  // Дозволяємо лише один кінцевий слеш. Шлях, параметри чи дані входу не відкидаємо мовчки.
  const hasRootSlash = value === `${url.origin}/`;
  if ((value !== url.origin && !hasRootSlash) || /[*,]/.test(url.hostname)) {
    throw new Error(
      'APP_ORIGIN має містити одну адресу фронтенду малими літерами без шляху, параметрів і даних входу.',
    );
  }

  if (raw !== value)
    console.warn('APP_ORIGIN містила зайві пробільні символи по краях. Їх прибрано.');
  if (hasRootSlash) console.warn('Кінцевий слеш в APP_ORIGIN прибрано.');
  return url;
}

export function authConfig(): AuthConfig {
  const url = readAppOrigin();
  const secret = process.env.SESSION_SECRET ?? '';
  if (Buffer.byteLength(secret) < 32) {
    throw new Error('Задайте SESSION_SECRET (щонайменше 32 випадкові байти).');
  }

  // Довіряємо X-Forwarded-For лише від явно вказаних проксі.
  const trustProxy = process.env.TRUST_PROXY_CIDRS?.split(',')
    .map((address) => address.trim())
    .filter(Boolean);

  return {
    origin: url.origin,
    secret,
    secure: url.protocol === 'https:',
    trustProxy: trustProxy?.length ? trustProxy : undefined,
  };
}