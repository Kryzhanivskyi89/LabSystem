import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
export interface AuthConfig {
  origin: string;
  secret: string;
  secure: boolean;
  trustProxy?: number | string[];
}
export const SESSION_MS = 8 * 60 * 60 * 1000;
const CSRF_MS = 30 * 60 * 1000;
export const randomToken = () => randomBytes(32).toString('base64url');
export const mac = (secret: string, purpose: string, value: string) =>
  createHmac('sha256', secret).update(`${purpose}\0${value}`).digest('base64url');
export function same(a: string, b: string) {
  const aa = Buffer.from(a),
    bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
export function cookieNames(c: AuthConfig) {
  return {
    sid: c.secure ? '__Host-lab_sid' : 'lab_sid',
    csrf: c.secure ? '__Host-lab_csrf' : 'lab_csrf',
  };
}
export function readCookie(req: Request, name: string): string {
  const pairs = (req.headers.cookie ?? '').split(';').map((x) => x.trim());
  const matches = pairs.filter((x) => x.startsWith(`${name}=`));
  return matches.length === 1 ? matches[0]!.slice(name.length + 1) : '';
}
const options = (c: AuthConfig) => ({
  httpOnly: true,
  secure: c.secure,
  sameSite: 'lax' as const,
  path: '/',
});
export function sessionToken(req: Request, c: AuthConfig) {
  const value = readCookie(req, cookieNames(c).sid);
  return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : '';
}
export function setSession(res: Response, c: AuthConfig, token: string) {
  res.cookie(cookieNames(c).sid, token, { ...options(c), maxAge: SESSION_MS });
  res.clearCookie(cookieNames(c).csrf, options(c));
}
export function clearSession(res: Response, c: AuthConfig) {
  for (const name of Object.values(cookieNames(c))) res.clearCookie(name, options(c));
}
function csrfValid(req: Request, c: AuthConfig, token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [nonce, expiry, signature] = parts as [string, string, string];
  const until = Number(expiry);
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(nonce) ||
    !Number.isSafeInteger(until) ||
    until <= Date.now() ||
    until > Date.now() + CSRF_MS
  )
    return false;
  return same(signature, mac(c.secret, 'csrf', `${nonce}.${expiry}.${sessionToken(req, c)}`));
}
export function issueCsrf(req: Request, res: Response, c: AuthConfig) {
  const previous = readCookie(req, cookieNames(c).csrf);
  if (csrfValid(req, c, previous)) return previous;
  const base = `${randomToken()}.${Date.now() + CSRF_MS}`;
  const token = `${base}.${mac(c.secret, 'csrf', `${base}.${sessionToken(req, c)}`)}`;
  res.cookie(cookieNames(c).csrf, token, { ...options(c), maxAge: CSRF_MS });
  return token;
}
export function checkCsrf(req: Request, c: AuthConfig) {
  const token = req.get('X-CSRF-Token') ?? '';
  return (
    req.get('Origin') === c.origin &&
    token.length < 256 &&
    same(token, readCookie(req, cookieNames(c).csrf)) &&
    csrfValid(req, c, token)
  );
}
