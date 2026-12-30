// Minimal static web server for the tests: serves a folder like a plain web server would
// (folder → index.html). Usage: node scripts/serve-static.mjs <folder> <port>
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, normalize, extname, relative, isAbsolute, sep } from 'node:path';

const [dir = 'test/output', port = '4174'] = process.argv.slice(2);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};
createServer((req, res) => {
  const root = normalize(dir);
  let file = normalize(join(root, decodeURIComponent(req.url.split('?')[0])));
  // containment via relative() – startsWith(root) would let "/../root-sibling" through
  const rel = relative(root, file);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return res.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return res.writeHead(404).end('not found');
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  createReadStream(file).pipe(res);
}).listen(Number(port), () => console.log(`serving ${dir} on http://localhost:${port}/`));
