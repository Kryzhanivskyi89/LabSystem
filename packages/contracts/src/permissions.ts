import { z } from 'zod';
export const roles = ['admin', 'worker', 'viewer'] as const;
export const roleSchema = z.enum(roles);
export type Role = z.infer<typeof roleSchema>;
export const permissions = [
  'requests.read',
  'requests.create',
  'requests.update',
  'requests.changeStatus',
  'users.manage',
  'requests.export',
] as const;
export const permissionSchema = z.enum(permissions);
export type Permission = z.infer<typeof permissionSchema>;
const worker: readonly Permission[] = [
  'requests.read',
  'requests.create',
  'requests.update',
  'requests.changeStatus',
];
const matrix: Readonly<Record<Role, readonly Permission[]>> = {
  admin: permissions,
  worker,
  viewer: ['requests.read'],
};
export const getPermissions = (role: Role): Permission[] => [...matrix[role]];
export const hasPermission = (role: Role, permission: Permission): boolean =>
  matrix[role].includes(permission);
export const roleLabels: Record<Role, string> = {
  admin: 'Адміністратор',
  worker: 'Працівник',
  viewer: 'Спостерігач',
};
