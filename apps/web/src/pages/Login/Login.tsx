import { useForm } from 'react-hook-form';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loginSchema } from '@lab/contracts';
import type { LoginInput } from '@lab/contracts';
import {
  discardCredential,
  errorMessage,
  stageCredential,
  useLoginMutation,
} from '../../services/api';
import styles from './Login.module.css';
export function Login({ refresh }: { refresh: () => Promise<unknown> }) {
  const {
    register,
    handleSubmit,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ defaultValues: { login: '', password: '' } });
  const [login] = useLoginMutation();
  const [message, setMessage] = useState('');
  const navigate = useNavigate();
  const submit = handleSubmit(async (values) => {
    setMessage('');
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      setMessage('Вкажіть коректний логін і пароль.');
      return;
    }
    const key = stageCredential(parsed.data.password, parsed.data.login);
    try {
      await login(key).unwrap();
      resetField('password');
      await refresh();
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      discardCredential(key);
    }
  });
  return (
    <section className={styles.card} aria-labelledby="login-heading">
      <p className={styles.kicker}>Lab System</p>
      <h1 id="login-heading">Вхід до системи</h1>
      <form className={styles.form} onSubmit={submit} noValidate>
        <label className={styles.label}>
          Логін
          <input
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            disabled={isSubmitting}
            {...register('login', { required: 'Вкажіть логін.' })}
            aria-invalid={!!errors.login}
          />
        </label>
        {errors.login && (
          <span role="alert" className={styles.error}>
            {errors.login.message}
          </span>
        )}
        <label className={styles.label}>
          Пароль
          <input
            type="password"
            autoComplete="current-password"
            disabled={isSubmitting}
            {...register('password', { required: 'Вкажіть пароль.' })}
            aria-invalid={!!errors.password}
          />
        </label>
        {errors.password && (
          <span role="alert" className={styles.error}>
            {errors.password.message}
          </span>
        )}
        {message && (
          <p role="alert" className={styles.error}>
            {message}
          </p>
        )}
        <button disabled={isSubmitting} type="submit">
          {isSubmitting ? 'Входимо…' : 'Увійти'}
        </button>
      </form>
    </section>
  );
}
