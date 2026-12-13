import { config } from '../config/env.js';
import { connectDatabase, closeDatabase, databaseReady } from '../config/database.js';
import { User } from '../models/User.js';
import { replacePassword } from '../services/users.js';
import { loginNameSchema, newPasswordSchema } from '@lab/contracts';
import { hiddenInput } from './hiddenInput.js';
async function main() {
  const login = loginNameSchema.safeParse(process.argv[2]);
  if (!login.success || process.argv.length !== 3) {
    console.error('Використання: npm run users:reset-password -- lab_admin');
    process.exitCode = 1;
    return;
  }
  await connectDatabase(config.mongoUri);
  if (!databaseReady()) throw new Error('База недоступна.');
  const user = await User.findOne({ login: login.data });
  if (!user) {
    console.error('Обліковий запис не знайдено.');
    process.exitCode = 1;
    return;
  }
  const password = await hiddenInput('Новий пароль: ');
  const confirmation = await hiddenInput('Повторіть новий пароль: ');
  if (password !== confirmation || !newPasswordSchema.safeParse(password).success) {
    console.error('Паролі не збігаються або не відповідають вимогам.');
    process.exitCode = 1;
    return;
  }
  if (!(await replacePassword(user._id.toString(), password)))
    throw new Error('Обліковий запис відсутній.');
  console.info('Пароль замінено, попередні сесії анульовано. Роль та стан блокування не змінено.');
}
try {
  await main();
} catch {
  console.error('Не вдалося завершити заміну пароля.');
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
