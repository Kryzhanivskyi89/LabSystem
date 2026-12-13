import { config, authConfig } from './config/env.js';
import { closeDatabase, connectDatabase, databaseReady } from './config/database.js';
import { createApp } from './app.js';
import { User } from './models/User.js';
import { Session } from './models/Session.js';
import { LoginAttempt } from './models/LoginAttempt.js';
import { LabRequest } from './models/LabRequest.js';
let indexesReady = false;

const server = createApp(() => databaseReady() && indexesReady, authConfig()).listen(
  config.port,
  '0.0.0.0',
  () => {
    console.info(`API запущено на порту ${config.port}.`);
  },
);
server.on('error', () => {
  console.error('Не вдалося запустити API.');
  process.exit(1);
});
void connectDatabase(config.mongoUri)
  .then(async () => {
    if (!databaseReady()) return;
    await Promise.all([User.init(), Session.init(), LoginAttempt.init(), LabRequest.init()]);
    indexesReady = true;
  })
  .catch(() => console.error('Не вдалося підготувати індекси бази.'));
let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  const timeout = setTimeout(() => process.exit(1), 10000);
  timeout.unref();
  server.close(() => {
    void closeDatabase().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
