import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { newPasswordSchema, roleLabels, roles, roleSchema } from '@lab/contracts';
import type { Profile, UserSummary, UserPatch } from '@lab/contracts';
import type { AppDispatch } from '../../app/store';
import {
  api,
  discardCredential,
  errorMessage,
  stageCredential,
  useChangePasswordMutation,
  useUpdateUserMutation,
  useUsersQuery,
} from '../../services/api';
import styles from './AdminUsers.module.css';
export function AdminUsers({ profile }: { profile: Profile }) {
  const { data, isLoading, isError, refetch } = useUsersQuery();
  const [update, { isLoading: updating }] = useUpdateUserMutation();
  const [changePassword, { isLoading: changing }] = useChangePasswordMutation();
  const [editing, setEditing] = useState<UserSummary | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState(false);
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const busy = updating || changing;
  const announce = (text: string, error = false) => {
    setMessage(text);
    setProblem(error);
  };
  const patch = async (id: string, changes: UserPatch) => {
    announce('');
    try {
      await update({ id, changes }).unwrap();
      announce('Зміни збережено. Попередні сесії користувача анульовано.');
    } catch (error) {
      announce(errorMessage(error), true);
      void refetch();
    }
  };
  const close = () => {
    setEditing(null);
    setPassword('');
    setConfirmation('');
  };
  const savePassword = async () => {
    if (!editing) return;
    announce('');
    if (password !== confirmation) {
      announce('Паролі не збігаються.', true);
      return;
    }
    if (!newPasswordSchema.safeParse(password).success) {
      announce('Пароль: щонайменше 12 символів, не більше 72 байтів UTF-8.', true);
      return;
    }
    const key = stageCredential(password);
    try {
      await changePassword({ id: editing.id, key }).unwrap();
      const own = editing.id === profile.id;
      close();
      if (own) {
        dispatch(api.util.resetApiState());
        navigate('/login', { replace: true });
        return;
      }
      announce('Пароль змінено. Попередні сесії анульовано.');
    } catch (error) {
      announce(errorMessage(error), true);
    } finally {
      discardCredential(key);
    }
  };
  return (
    <section>
      <h1 className={styles.heading}>Облікові записи працівників</h1>
      <p>Змінюйте права, стан доступу та паролі. Власну роль і стан доступу змінити не можна.</p>
      {message && (
        <p role={problem ? 'alert' : 'status'} className={problem ? styles.error : styles.success}>
          {message}
        </p>
      )}
      {isLoading ? (
        <p role="status">Завантаження…</p>
      ) : isError ? (
        <div role="alert">
          Не вдалося отримати список. <button onClick={() => void refetch()}>Повторити</button>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Логін</th>
                <th scope="col">Роль</th>
                <th scope="col">Стан</th>
                <th scope="col">Дії</th>
              </tr>
            </thead>
            <tbody>
              {data?.map((user) => (
                <tr key={user.id}>
                  <td>
                    {user.login}
                    {user.id === profile.id ? ' (ви)' : ''}
                  </td>
                  <td>
                    <select
                      aria-label={`Роль ${user.login}`}
                      disabled={busy || user.id === profile.id}
                      value={user.role}
                      onChange={(event) => {
                        const role = roleSchema.parse(event.target.value);
                        if (window.confirm(`Змінити роль ${user.login}?`))
                          void patch(user.id, { role });
                      }}
                    >
                      {roles.map((role) => (
                        <option key={role} value={role}>
                          {roleLabels[role]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{user.isActive ? 'Активний' : 'Заблокований'}</td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        disabled={busy || user.id === profile.id}
                        onClick={() => {
                          if (
                            window.confirm(
                              `${user.isActive ? 'Заблокувати' : 'Розблокувати'} ${user.login}?`,
                            )
                          )
                            void patch(user.id, { isActive: !user.isActive });
                        }}
                      >
                        {user.isActive ? 'Заблокувати' : 'Розблокувати'}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => {
                          close();
                          setEditing(user);
                          announce('');
                        }}
                      >
                        Змінити пароль
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <form
          className={styles.password}
          onSubmit={(e) => {
            e.preventDefault();
            void savePassword();
          }}
        >
          <h2>Новий пароль для {editing.login}</h2>
          <label>
            Новий пароль
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              required
            />
          </label>
          <label>
            Повторіть пароль
            <input
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              disabled={busy}
              required
            />
          </label>
          <div className={styles.actions}>
            <button type="submit" disabled={busy}>
              Зберегти пароль
            </button>
            <button type="button" onClick={close} disabled={busy}>
              Скасувати
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
