import { useState } from 'react';
import { exportRequestSchema, statuses, statusLabels } from '@lab/contracts';
import type { ExportRequest, Status } from '@lab/contracts';
import { useExportRequestsMutation, useCatalogQuery, errorMessage } from '../../services/api';
import styles from './DataExport.module.css';
export function DataExport() {
  const [mode, setMode] = useState<ExportRequest['mode']>('all');
  const [ids, setIds] = useState(''),
    [q, setQ] = useState(''),
    [year, setYear] = useState(''),
    [status, setStatus] = useState<Status | ''>(''),
    [indicatorId, setIndicatorId] = useState('');
  const { data: catalog } = useCatalogQuery();
  const [download, { isLoading }] = useExportRequestsMutation();
  const [message, setMessage] = useState(''),
    [failed, setFailed] = useState(false);
  const submit = async () => {
    setMessage('');
    setFailed(false);
    const payload =
      mode === 'all'
        ? { mode }
        : mode === 'ids'
          ? { mode, ids: [...new Set(ids.split(/[\s,;]+/).filter(Boolean))] }
          : {
              mode,
              filter: {
                ...(q.trim() ? { q: q.trim() } : {}),
                ...(year ? { year: Number(year) } : {}),
                ...(status ? { status } : {}),
                ...(indicatorId ? { indicatorId } : {}),
              },
            };
    const parsed = exportRequestSchema.safeParse(payload);
    if (!parsed.success) {
      setFailed(true);
      setMessage('Перевірте ID або значення фільтрів.');
      return;
    }
    if (!window.confirm('Завантажити конфіденційні дані на цей пристрій?')) return;
    try {
      const count = await download(parsed.data).unwrap();
      setMessage(`Сформовано файл для завантаження. Запитів: ${count}.`);
    } catch (e) {
      setFailed(true);
      setMessage(errorMessage(e));
    }
  };
  return (
    <section className={styles.page}>
      <h1>Експорт даних</h1>
      <p>
        Завантажте повні збережені запити, довідники та журнал змін у JSON. Паролі, сесії та ключі
        не включаються. Файл не змінює базу даних.
      </p>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label>
          Обсяг
          <select
            value={mode}
            disabled={isLoading}
            onChange={(e) => setMode(e.target.value as ExportRequest['mode'])}
          >
            <option value="all">Усі запити</option>
            <option value="ids">Вибрані ID</option>
            <option value="filter">За фільтром</option>
          </select>
        </label>
        {mode === 'ids' && (
          <label>
            Системні ID (через пробіл, кому або новий рядок)
            <textarea
              value={ids}
              onChange={(e) => setIds(e.target.value)}
              disabled={isLoading}
              required
            />
          </label>
        )}
        {mode === 'filter' && (
          <>
            <label>
              Пошук
              <input
                maxLength={200}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                disabled={isLoading}
              />
            </label>
            <label>
              Рік
              <input
                type="number"
                min={1}
                max={9999}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                disabled={isLoading}
              />
            </label>
            <label>
              Статус
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as Status | '')}
                disabled={isLoading}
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
              Показник
              <select
                value={indicatorId}
                onChange={(e) => setIndicatorId(e.target.value)}
                disabled={isLoading || !catalog}
              >
                <option value="">Усі</option>
                {catalog?.items.map((i) => (
                  <option key={i.indicatorId} value={i.indicatorId}>
                    {i.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <button type="submit" disabled={isLoading}>
          {isLoading ? 'Формування…' : 'Завантажити JSON'}
        </button>
      </form>
      {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
      <p>
        Повна технічна копія БД і відновлення виконуються окремо через MongoDB Atlas. Зберігайте
        експорт у захищеному місці.
      </p>
    </section>
  );
}
