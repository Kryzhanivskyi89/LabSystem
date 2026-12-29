import { useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { Navigate, Route, Routes } from 'react-router-dom';

import { api, errorStatus, useMeQuery } from '../../services/api';
import type { AppDispatch } from '../store';
import { Layout } from '../../components/Layout/Layout';
import { ProtectedRoute } from '../../components/ProtectedRoute/ProtectedRoute';
import { Login } from '../../pages/Login/Login';
import { Dashboard } from '../../pages/Dashboard/Dashboard';
import { Registry } from '../../pages/Registry/Registry';
import { RequestEditor } from '../../pages/RequestEditor/RequestEditor';
import { RequestDetails } from '../../pages/RequestDetails/RequestDetails';
import { DataExport } from '../../pages/DataExport/DataExport';
import { AdminUsers } from '../../pages/AdminUsers/AdminUsers';
import styles from './App.module.css';

export function App() {

  const { data, isLoading, isError, error, refetch } = useMeQuery(undefined, {
    refetchOnFocus: true,
    pollingInterval: 30000,
    skipPollingIfUnfocused: true,
  });
  const dispatch = useDispatch<AppDispatch>();
  const previous = useRef<string | null>(null);
  const ended = isError && errorStatus(error) === 401;
  const profile = ended ? null : (data ?? null);

  useEffect(() => {
    if (ended && previous.current) {
      previous.current = null;
      dispatch(api.util.resetApiState());
    } else if (profile) previous.current = profile.id;
  }, [ended, profile, dispatch]);

  if (isLoading || (!data && !isError))
    return (
      <main className={styles.notice} role="status">
        Перевіряємо вхід…
      </main>
    );
  if (isError && !ended && !profile)
    return (
      <main className={styles.notice} role="alert">
        <h1>Не вдалося перевірити сесію</h1>
        <p>Перевірте підключення до API.</p>
        <button onClick={() => void refetch()}>Повторити</button>
      </main>
    );
  
  return (
    <Routes>
      <Route
        path="/login"
        element={
          profile ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <Login refresh={async () => refetch().unwrap()} />
          )
        }
      />

      <Route element={<ProtectedRoute profile={profile} />}>
        {profile && (
          <Route element={<Layout key={profile.id} profile={profile} />}>
            <Route path="/dashboard" element={<Dashboard profile={profile} />} />
            <Route path="/requests" element={<Registry profile={profile} />} />
            <Route path="/requests/:id" element={<RequestDetails profile={profile} />} />
            <Route element={<ProtectedRoute profile={profile} permission="requests.create" />}>
              <Route path="/requests/new" element={<RequestEditor key="new" />} />
            </Route>
            <Route element={<ProtectedRoute profile={profile} permission="requests.update" />}>
              <Route path="/requests/:id/edit" element={<RequestEditor key="edit" edit />} />
            </Route>
            <Route element={<ProtectedRoute profile={profile} permission="users.manage" />}>
              <Route path="/admin/users" element={<AdminUsers profile={profile} />} />
            </Route>
            <Route element={<ProtectedRoute profile={profile} permission="requests.export" />}>
              <Route path="/admin/export" element={<DataExport />} />
            </Route>
            <Route path="/search" element={<Navigate to="/requests" replace />} />
          </Route>
        )}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>

    </Routes>
  );
}
