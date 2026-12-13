import { Link, useParams, useLocation } from 'react-router-dom';
import { statuses, statusLabels } from '@lab/contracts';
import type { Profile, Status } from '@lab/contracts';
import {
  useRequestQuery,
  useCatalogQuery,
  useChangeStatusMutation,
  errorMessage,
} from '../../services/api';
import { RequestForm } from '../../components/RequestForm/RequestForm';
import styles from './RequestDetails.module.css';
export function RequestDetails({ profile }: { profile: Profile }) {
  const { id } = useParams();
  const location = useLocation();
  const fromRegistry = location.state?.from === '/requests';
  const r = useRequestQuery(id ?? '', {
    skip: !id,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const [changeStatus, change] = useChangeStatusMutation();
  const d = r.currentData;
  const c = useCatalogQuery(
    d ? { formVersion: d.formVersion, catalogVersion: d.catalogVersion } : undefined,
    { skip: !d },
  );
  if (!id) return <p role="alert">Запит не знайдено.</p>;
  if (r.error || c.error)
    return (
      <div role="alert">
        {errorMessage(r.error ?? c.error)}{' '}
        <button onClick={() => void (r.error ? r.refetch() : c.refetch())}>Повторити</button>
      </div>
    );
  if (!d || !c.currentData || r.isFetching) return <p role="status">Завантаження запиту…</p>;
  return (
    <section>
      <div className={styles.toolbar}>
        <Link to={fromRegistry ? '/requests' : '/dashboard'}>
          {fromRegistry ? '← Усі запити' : '← Дошка'}
        </Link>
        <span className={styles.id}>
          ID: {d.id} · версія {d.version}
        </span>
        {profile.permissions.includes('requests.changeStatus') ? (
          <label>
            Статус{' '}
            <select
              value={d.status}
              disabled={change.isLoading}
              onChange={(event) =>
                void changeStatus({
                  id: d.id,
                  expectedVersion: d.version,
                  status: event.target.value as Status,
                })
              }
            >
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabels[status]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <strong>{statusLabels[d.status]}</strong>
        )}
        {profile.permissions.includes('requests.update') && (
          <Link to={`/requests/${d.id}/edit`} state={location.state}>
            Редагувати
          </Link>
        )}
      </div>
      {change.error && change.originalArgs?.id === d.id && (
        <p className={styles.error} role="alert">
          {errorMessage(change.error)}
        </p>
      )}
      <RequestForm key={`${d.id}:${d.version}`} catalog={c.currentData} initial={d.form} readOnly />
    </section>
  );
}
