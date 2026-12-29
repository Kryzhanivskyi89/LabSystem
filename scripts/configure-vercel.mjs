import { writeFileSync } from 'node:fs';
const value = process.argv[2];
let target;
try {
  target = new URL(value);
} catch {
  console.error('Вкажіть HTTPS-адресу сервісу Render.');
  process.exit(1);
}
if (
  target.protocol !== 'https:' ||
  !/^[a-z0-9-]+\.onrender\.com$/.test(target.hostname) ||
  target.port ||
  target.username ||
  target.password ||
  target.pathname !== '/' ||
  target.search ||
  target.hash
) {
  console.error('Потрібна чиста адреса https://<service>.onrender.com без шляху.');
  process.exit(1);
}
const config = {
  installCommand: 'npm ci --include=dev',
  buildCommand: 'npm run build:web',
  outputDirectory: 'apps/web/dist',
  framework: 'vite',
  routes: [
    {
      src: '/(.*)',
      headers: { 'Content-Security-Policy': 'upgrade-insecure-requests' },
      continue: true,
    },
    { src: '/api', dest: `${target.origin}/api` },
    { src: '/api/(.*)', dest: `${target.origin}/api/$1` },
    { handle: 'filesystem' },
    { src: '/.*', dest: '/index.html' },
  ],
};
writeFileSync(new URL('../vercel.json', import.meta.url), JSON.stringify(config, null, 2) + '\n');
console.info('Конфігурацію Vercel записано. Перевірте середовище перед публікацією.');
