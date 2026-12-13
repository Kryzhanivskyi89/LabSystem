import styles from './Footer.module.css';

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div>
          <p>Випробувальна лабораторія «Відділ агроекології і біобезпеки»</p>
          <p>Інститут агроекології і природокористування НААН</p>
        </div>
        <div className={styles.credits}>
          <p>© {new Date().getFullYear()}. Усі права захищені.</p>
          <p>
            Розроблено{' '}
            <a
              href="https://kryzhanivskyi89.github.io/portfolio/"
              target="_blank"
              rel="noopener noreferrer"
            >
              {'<AndrewDev/>'}
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
