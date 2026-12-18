import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.LAB_PORT || 3110);
const apiBase = process.env.API_BASE_URL || 'http://127.0.0.1:3100';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

async function proxy(req, res) {
  try {
    const target = new URL(req.url, apiBase);
    const headers = {};
    for (const name of ['content-type', 'accept'])
      if (req.headers[name]) headers[name] = req.headers[name];
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const response = await fetch(target, {
      method: req.method || 'GET',
      headers,
      ...(body ? { body } : {}),
    });
    const payload = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, {
      'content-type': response.headers.get('content-type') || 'application/json',
      'cache-control': 'no-store',
    });
    res.end(payload);
  } catch {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({ error: { code: 'API_UNAVAILABLE', message: 'Backend API is unavailable' } }),
    );
  }
}

const server = http.createServer(async (req, res) => {
  if ((req.url || '') === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }
  if ((req.url || '').startsWith('/api/')) {
    await proxy(req, res);
    return;
  }
  const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (file !== root && !file.startsWith(`${root}${path.sep}`)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  try {
    const content = await readFile(file);
    res.writeHead(200, {
      'content-type': mime[path.extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});
server.on('error', (error) => {
  console.error(error);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => console.log(`[coin-lab] http://127.0.0.1:${port}/`));
