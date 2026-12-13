import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { formatDate, statuses, statusLabels } from '@lab/contracts';
import type { Profile, Status } from '@lab/contracts';
import {
  useRequestsQuery,
  useSearchRequestsQuery,
  useCatalogQuery,
  errorMessage,
} from '../../services/api';
import { emptyFilters, toSearchFilter, listOptions } from '../../services/requestLists';
import type { RegistryMemory } from '../../components/Layout/Layout';
import type { RegistryFilters } from '../../services/requestLists';
import styles from './Registry.module.css';

export function Registry({ profile }: { profile: Profile }) {
  const memory = useOutletContext<RegistryMemory>();
  const nav = useNavigate();
  const [draft, setDraft] = useState(memory.current.draft);
  const [applied, setApplied] = useState(memory.current.applied);
  const restored = useRef(false);
  const targetScroll = useRef(memory.current.scroll);
  const update = (next: RegistryFilters) => {
    memory.current.draft = next;
    setDraft(next);
  };
  const apply = (next: RegistryFilters) => {
    memory.current.applied = next;
    setApplied(next);
  };
  // Поля фільтра застосовуються відразу, текст — через 300 мс або Enter.
  useEffect(() => {
    const t = setTimeout(() => {
      memory.current.applied = draft;
      setApplied(draft);
    }, 300);
    return () => clearTimeout(t);
  }, [draft, memory]);
  const filter = toSearchFilter(applied);
  const filtering = Object.keys(filter).length > 0;
  const all = useRequestsQuery(undefined, { ...listOptions, skip: filtering });
  const search = useSearchRequestsQuery(filter, { ...listOptions, skip: !filtering });
  const catalog = useCatalogQuery();
  const result = filtering ? search : all;
  const rows = result.currentData;
  const change = (next: RegistryFilters) => {
    update(next);
    apply(next);
  };
  const reset = () => {
    change(emptyFilters());
    if (!filtering) void all.refetch();
  };
  useLayoutEffect(() => {
    if (rows && !restored.current) {
      restored.current = true;
      window.scrollTo(0, targetScroll.current);
    }
  }, [rows]);
  useEffect(() => {
    const save = () => {
      if (restored.current) memory.current.scroll = window.scrollY;
    };
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [memory]);
  const remember = () => {
    memory.current.scroll = window.scrollY;
  };
  return (
    <section className={styles.page}>
      <header className={styles.heading}>
        <div>
          <h1>Усі запити</h1>
          <p>Реєстр лабораторних запитів</p>
        </div>
        {profile.permissions.includes('requests.create') && (
          <Link className={styles.primary} to="/requests/new">
            + Новий запит
          </Link>
        )}
      </header>
      <form
        className={styles.filters}
        onSubmit={(e) => {
          e.preventDefault();
          apply(draft);
        }}
      >
        <label>
          Пошук
          <input
            type="search"
            value={draft.q}
            maxLength={200}
            placeholder="ID, акт, замовник, код, зразки"
            onChange={(e) => {
              const next = { ...draft, q: e.target.value };
              update(next);
              if (!next.q.trim()) apply(next);
            }}
          />
        </label>
        <label>
          Статус
          <select
            value={draft.status}
            onChange={(e) => change({ ...draft, status: e.target.value as Status | '' })}
          >
            <option value="">Усі</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {statusLabels[s]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Рік складання
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            value={draft.year}
            placeholder="Усі"
            onChange={(e) => change({ ...draft, year: e.target.value.replace(/\D/g, '') })}
          />
        </label>
        <label>
          Показник
          <select
            value={draft.indicatorId}
            disabled={!catalog.currentData}
            onChange={(e) => change({ ...draft, indicatorId: e.target.value })}
          >
            <option value="">Усі</option>
            {catalog.currentData?.groups.map((g) => (
              <optgroup key={g.name} label={g.name}>
                {g.items.map((i) => (
                  <option key={i.indicatorId} value={i.indicatorId}>
                    {i.name} ({i.indicatorId})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="submit">Знайти</button>
        <button type="button" onClick={reset}>
          Скинути все
        </button>
      </form>
      {catalog.isError && (
        <p role="alert">
          Не вдалося завантажити показники.{' '}
          <button onClick={() => void catalog.refetch()}>Повторити</button>
        </p>
      )}
      {result.isError ? (
        <div className={styles.notice} role="alert">
          {errorMessage(result.error)}{' '}
          <button onClick={() => void result.refetch()}>Повторити</button>
        </div>
      ) : !rows ? (
        <p className={styles.notice} role="status">
          Завантаження запитів…
        </p>
      ) : (
        <>
          <p className={styles.count} role="status">
            {filtering ? 'Знайдено' : 'Усього'}: {rows.length}
            {result.isFetching ? ' · Оновлення…' : ''}
          </p>
          {!rows.length ? (
            <p className={styles.notice}>
              {filtering ? 'За заданими умовами нічого не знайдено.' : 'Запитів ще немає.'}
            </p>
          ) : (
            <div className={styles.scroll}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">ID / дата</th>
                    <th scope="col">Акт</th>
                    <th scope="col">Замовник</th>
                    <th scope="col">Зразки</th>
                    <th scope="col">Код зразків</th>
                    <th scope="col">Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest('a')) return;
                        remember();
                        nav(`/requests/${r.id}`, { state: { from: '/requests' } });
                      }}
                    >
                      <td>
                        <Link
                          to={`/requests/${r.id}`}
                          state={{ from: '/requests' }}
                          onClick={remember}
                        >
                          {r.id}
                        </Link>
                        <small>{formatDate(r.requestDate)}</small>
                      </td>
                      <td>{r.acceptanceActNumber ?? '—'}</td>
                      <td>{r.customerName}</td>
                      <td>{r.sampleSummary}</td>
                      <td className={styles.code}>{r.sampleCode}</td>
                      <td>
                        <span className={styles[r.status]}>{statusLabels[r.status]}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
