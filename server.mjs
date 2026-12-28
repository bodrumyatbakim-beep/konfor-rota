import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const kok = fileURLToPath(new URL('./public/', import.meta.url)), port = Number(process.env.PORT) || 5178;
const tip = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.bin': 'application/octet-stream', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer(async (q, s) => {
  try {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(kok, p === '/' ? 'index.html' : p);
    if (!f.startsWith(kok)) throw 0;
    const b = await readFile(f); s.writeHead(200, { 'content-type': tip[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }); s.end(b);
  } catch { s.writeHead(404); s.end('Yok'); }
}).listen(port, '127.0.0.1', () => console.log(`Konfor Rota: http://localhost:${port}`));
