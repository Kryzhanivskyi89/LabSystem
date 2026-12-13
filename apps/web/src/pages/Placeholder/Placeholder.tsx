import { Link } from 'react-router-dom';
import styles from './Placeholder.module.css';
export function Placeholder({ title }: { title: string }) {
  return (
    <section className={styles.card}>
      <h1>{title}</h1>
      <p>
        Цей розділ ще не реалізовано. Зараз доступні вхід, ролі та керування обліковими записами.
      </p>
      <Link to="/dashboard">Повернутися на дошку</Link>
    </section>
  );
}
