// Tiny static server: node serve.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url)), port = +process.argv[2] || 4191;
const types = { '.html': 'text/html', '.js': 'text/javascript' };
createServer(async (q, r) => {
  try {
    const path = normalize(join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')));
    if (!path.startsWith(root + sep) || !types[extname(path)]) throw 0;
    const body = await readFile(path); r.writeHead(200, { 'content-type': types[extname(path)] + '; charset=utf-8', 'cache-control': 'no-store' }); r.end(body);
  } catch { r.writeHead(404); r.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log('Slow Train: http://localhost:' + port));
