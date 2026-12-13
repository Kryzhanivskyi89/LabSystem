import mongoose from 'mongoose';

export function databaseReady(): boolean {
  return mongoose.connection.readyState === 1;
}
export async function connectDatabase(uri: string): Promise<void> {
  if (!uri) {
    console.warn('Тестове підключення до бази не налаштовано.');
    return;
  }
  mongoose.connection.on('error', () => console.error('Помилка з’єднання з базою.'));
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.info('З’єднання з базою встановлено.');
  } catch {
    console.error('Не вдалося підключитися до бази. Перевірте налаштування та перезапустіть API.');
  }
}
export async function closeDatabase(): Promise<void> {
  await mongoose.disconnect();
}
