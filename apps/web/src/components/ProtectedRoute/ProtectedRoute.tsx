import { Navigate, Outlet } from 'react-router-dom';
import type { Permission, Profile } from '@lab/contracts';
import styles from './ProtectedRoute.module.css';
export function ProtectedRoute({
  profile,
  permission,
}: {
  profile: Profile | null;
  permission?: Permission;
}) {
  if (!profile) return <Navigate to="/login" replace />;
  if (permission && !profile.permissions.includes(permission))
    return (
      <section className={styles.notice} role="alert">
        <h1>Доступ заборонено</h1>
        <p>У вас немає дозволу на цю дію.</p>
      </section>
    );
  return <Outlet />;
}
