// Copies the data rendered in the weewx container into the frontend as fixtures,
// so `npm run dev` works without Docker (served by the plugin in vite.config.js).
import { cpSync, existsSync, mkdirSync } from 'node:fs';

const src = 'test/output/v2';
const dst = 'frontend/fixtures/v2';
if (!existsSync(src)) {
  console.error(`${src} is missing – run "npm run weewx" first.`);
  process.exit(1);
}
mkdirSync(dst, { recursive: true });
cpSync(src, dst, { recursive: true });
cpSync('test/output/llms.txt', 'frontend/fixtures/llms.txt');
if (existsSync('test/output/archive')) cpSync('test/output/archive', 'frontend/fixtures/archive', { recursive: true });
console.log(`Fixtures updated: ${src} -> ${dst}`);
