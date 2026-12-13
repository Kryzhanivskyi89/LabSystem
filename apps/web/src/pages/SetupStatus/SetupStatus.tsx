import { useHealthQuery } from '../../services/api';
import styles from './SetupStatus.module.css';

export function SetupStatus() {
  const { data, isFetching, isError, refetch } = useHealthQuery();
  const message = isFetching
    ? 'Перевіряємо…'
    : isError
      ? 'API недоступний.'
      : data?.status === 'ok'
        ? 'API та база даних готові.'
        : 'API відповідає, база даних ще не готова.';
  return (
    <section className={styles.card} aria-labelledby="setup-heading">
      <p className={styles.kicker}>Етап 2 · Технічна перевірка</p>
      <h1 id="setup-heading">Каркас застосунку</h1>
      <p>
        Ця сторінка призначена для розробника. Вхід і реєстрація запитів будуть реалізовані на
        наступних етапах.
      </p>
      <div className={styles.status} role="status" aria-live="polite">
        <strong>Стан підключення</strong>
        <span>{message}</span>
      </div>
      <button className={styles.button} onClick={() => void refetch()} disabled={isFetching}>
        Перевірити ще раз
      </button>
    </section>
  );
}
