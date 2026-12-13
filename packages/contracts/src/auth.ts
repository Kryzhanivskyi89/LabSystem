import { z } from 'zod';
import { roleSchema, permissionSchema } from './permissions.js';
export const loginNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,32}$/, 'Некоректний логін.');
// bcrypt має межу 72 байти UTF-8. Не обрізаємо й не нормалізуємо пароль.
const passwordBytes = (s: string) => new TextEncoder().encode(s).length <= 72 && !s.includes('\0');
export const loginPasswordSchema = z
  .string()
  .min(1)
  .refine(passwordBytes, 'Некоректна довжина пароля.');
export const newPasswordSchema = z
  .string()
  .min(12, 'Пароль має містити щонайменше 12 символів.')
  .refine(
    passwordBytes,
    'Пароль має містити не більше 72 байтів UTF-8 та не містити нульового символу.',
  );
export const loginSchema = z
  .object({ login: loginNameSchema, password: loginPasswordSchema })
  .strict();
export const idSchema = z.string().regex(/^[0-9a-f]{24}$/i);
export const profileSchema = z
  .object({
    id: idSchema,
    login: loginNameSchema,
    role: roleSchema,
    permissions: z.array(permissionSchema),
  })
  .strict();
export const userSummarySchema = z
  .object({ id: idSchema, login: loginNameSchema, role: roleSchema, isActive: z.boolean() })
  .strict();
export const userPatchSchema = z
  .object({ role: roleSchema.optional(), isActive: z.boolean().optional() })
  .strict()
  .refine((v) => v.role !== undefined || v.isActive !== undefined, 'Вкажіть зміну.');
export const passwordChangeSchema = z.object({ password: newPasswordSchema }).strict();
export const csrfSchema = z.object({ csrfToken: z.string().min(1) }).strict();
export type Profile = z.infer<typeof profileSchema>;
export type UserSummary = z.infer<typeof userSummarySchema>;
export type UserPatch = z.infer<typeof userPatchSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
