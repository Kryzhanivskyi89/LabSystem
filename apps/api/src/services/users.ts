import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { getPermissions, newPasswordSchema, roleSchema } from '@lab/contracts';
import type { Profile, UserSummary } from '@lab/contracts';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
export const hashPassword = (password: string) =>
  bcrypt.hash(newPasswordSchema.parse(password), 12);
const dummyHash = bcrypt.hashSync(randomBytes(32).toString('hex'), 12);
export const verifyPassword = (password: string, hash?: string) =>
  bcrypt.compare(password, hash ?? dummyHash);
type SafeUser = { _id: { toString(): string }; login: string; role: string; isActive: boolean };
export function userSummary(u: SafeUser): UserSummary {
  return {
    id: u._id.toString(),
    login: u.login,
    role: roleSchema.parse(u.role),
    isActive: u.isActive,
  };
}
export function profile(u: SafeUser): Profile {
  const { id, login, role } = userSummary(u);
  return { id, login, role, permissions: getPermissions(role) };
}
export async function revokeSessions(userId: string) {
  await Session.deleteMany({ userId });
}
export async function replacePassword(userId: string, password: string): Promise<boolean> {
  const hash = await hashPassword(password);
  const user = await User.findByIdAndUpdate(userId, {
    $set: { passwordHash: hash },
    $inc: { authVersion: 1 },
  });
  if (!user) return false;
  await revokeSessions(userId);
  return true;
}
export const initialUsers = [
  { login: 'lab_admin', role: 'admin' },
  { login: 'lab_worker', role: 'worker' },
  { login: 'lab_viewer', role: 'viewer' },
] as const;
export async function initializeUsers(passwords: ReadonlyMap<string, string>) {
  await User.init();
  // Перевірка всіх конфліктів до першого запису; upsert ніколи не змінює наявний запис.
  for (const entry of initialUsers) {
    const existing = await User.findOne({ login: entry.login });
    if (existing && existing.role !== entry.role) throw new Error(`Конфлікт ролі: ${entry.login}.`);
  }
  let created = 0;
  for (const entry of initialUsers) {
    const existing = await User.findOne({ login: entry.login });
    if (existing) {
      if (existing.role !== entry.role) throw new Error(`Конфлікт ролі: ${entry.login}.`);
      continue;
    }
    const password = passwords.get(entry.login);
    if (password === undefined) throw new Error('Відсутній пароль.');
    try {
      await User.create({ ...entry, passwordHash: await hashPassword(password), isActive: true });
      created++;
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
        const current = await User.findOne({ login: entry.login });
        if (current?.role === entry.role) continue;
      }
      throw error;
    }
  }
  return created;
}
