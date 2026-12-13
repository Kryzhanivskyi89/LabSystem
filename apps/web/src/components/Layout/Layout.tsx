import { useState, useRef } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { roleLabels } from '@lab/contracts';
import type { Profile } from '@lab/contracts';
import { api, errorMessage, errorStatus, useLogoutMutation } from '../../services/api';
import type { AppDispatch } from '../../app/store';
import { emptyFilters } from '../../services/requestLists';
import type { RegistryFilters } from '../../services/requestLists';
import styles from './Layout.module.css';

export type RegistryMemory = {
  current: { draft: RegistryFilters; applied: RegistryFilters; scroll: number };
};
export function Layout({ profile }: { profile: Profile }) {
  const registryMemory = useRef({ draft: emptyFilters(), applied: emptyFilters(), scroll: 0 });
  const [logout, { isLoading }] = useLogoutMutation();
  const [message, setMessage] = useState('');
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const exit = async () => {
    setMessage('');
    try {
      await logout().unwrap();
    } catch (error) {
      if (errorStatus(error) !== 401) {
        setMessage(errorMessage(error));
        return;
      }
    }
    dispatch(api.util.resetApiState());
    navigate('/login', { replace: true });
  };
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    isActive ? styles.active : styles.link;
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>Lab System</div>
        <nav aria-label="Основна навігація" className={styles.nav}>
          <NavLink to="/dashboard" className={linkClass}>
            Дошка
          </NavLink>
          <NavLink to="/requests" end className={linkClass}>
            Усі запити
          </NavLink>
          {profile.permissions.includes('requests.create') && (
            <NavLink to="/requests/new" className={linkClass}>
              Новий запит
            </NavLink>
          )}
          {profile.permissions.includes('users.manage') && (
            <NavLink to="/admin/users" className={linkClass}>
              Працівники
            </NavLink>
          )}
          {profile.permissions.includes('requests.export') && (
            <NavLink to="/admin/export" className={linkClass}>
              Експорт даних
            </NavLink>
          )}
        </nav>
        <div className={styles.account}>
          <span>
            <strong>{profile.login}</strong>
            <small>{roleLabels[profile.role]}</small>
          </span>
          <button type="button" disabled={isLoading} onClick={() => void exit()}>
            Вийти
          </button>
        </div>
      </header>
      {message && (
        <p className={styles.error} role="alert">
          {message}
        </p>
      )}
      <main className={styles.main}>
        <Outlet context={registryMemory} />
      </main>
    </div>
  );
}
