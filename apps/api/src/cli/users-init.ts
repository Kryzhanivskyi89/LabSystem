import { config } from '../config/env.js';
import { connectDatabase, closeDatabase, databaseReady } from '../config/database.js';
import { initialUsers, initializeUsers } from '../services/users.js';
import { User } from '../models/User.js';
import { newPasswordSchema } from '@lab/contracts';
import { hiddenInput } from './hiddenInput.js';
async function main() {
  await connectDatabase(config.mongoUri);
  if (!databaseReady()) throw new Error('База недоступна.');
  await User.init();
  for (const entry of initialUsers) {
    const existing = await User.findOne({ login: entry.login });
    if (existing && existing.role !== entry.role) {
      console.error(`Конфлікт ролі: ${entry.login}. Нічого не змінено.`);
      process.exitCode = 1;
      return;
    }
  }
  const passwords = new Map<string, string>();
  try {
    for (const entry of initialUsers) {
      const password = await hiddenInput(`Пароль для ${entry.login}: `);
      if (!newPasswordSchema.safeParse(password).success) {
        console.error('Пароль: щонайменше 12 символів, не більше 72 байтів UTF-8.');
        process.exitCode = 1;
        return;
      }
      passwords.set(entry.login, password);
    }
    const count = await initializeUsers(passwords);
    console.info(`Створено записів: ${count}. Наявні паролі, ролі та стан доступу не змінено.`);
  } finally {
    passwords.clear();
  }
}
try {
  await main();
} catch {
  console.error(
    'Ініціалізацію не завершено. Перевірте підключення, ролі та параметри введення. Повторний запуск не перезаписує записи.',
  );
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
