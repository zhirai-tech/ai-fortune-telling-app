import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(webRoot, '../..');
const port = Number(process.env.WEB_PORT || 3101);
const apiBase = process.env.API_BASE_URL || 'http://127.0.0.1:3100';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('WEB_PORT must be a valid TCP port');
  process.exit(2);
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function safeStaticPath(urlPath) {
  const pathname = decodeURIComponent(urlPath.split('?')[0] || '/');
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const resolved = path.resolve(webRoot, relative);
  if (resolved !== webRoot && !resolved.startsWith(`${webRoot}${path.sep}`)) return null;
  return resolved;
}

function safeSharedPath(urlPath) {
  const pathname = decodeURIComponent(urlPath.split('?')[0] || '/');
  const relative = pathname.replace(/^\/shared\//, '');
  const resolved = path.resolve(repoRoot, 'shared', relative);
  if (!resolved.startsWith(`${path.resolve(repoRoot, 'shared')}${path.sep}`)) return null;
  return resolved;
}

async function proxy(req, res) {
  try {
    const target = new URL(req.url, apiBase);
    const headers = {};
    for (const name of ['content-type', 'accept', 'accept-language']) {
      if (req.headers[name]) headers[name] = req.headers[name];
    }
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
      'content-type': response.headers.get('content-type') || 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(payload);
  } catch {
    res.writeHead(502, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(
      JSON.stringify({ error: { code: 'API_UNAVAILABLE', message: 'Backend API is unavailable' } }),
    );
  }
}

const server = http.createServer(async (req, res) => {
  if ((req.url || '') === '/favicon.ico') {
    res.writeHead(204, { 'cache-control': 'no-store' });
    res.end();
    return;
  }
  if ((req.url || '').startsWith('/api/')) {
    await proxy(req, res);
    return;
  }
  if ((req.url || '').startsWith('/shared/')) {
    if ((req.url || '').split('?')[0] !== '/shared/bazi-schema.js') {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const sharedPath = safeSharedPath(req.url || '/');
    if (!sharedPath) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    try {
      const content = await readFile(sharedPath);
      const ext = path.extname(sharedPath).toLowerCase();
      res.writeHead(200, {
        'content-type': mimeTypes[ext] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(content);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
    return;
  }
  const filePath = safeStaticPath(req.url || '/');
  if (!filePath) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  try {
    const content = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'content-type': mimeTypes[ext] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(content);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

server.on('error', (error) => {
  console.error(`[web] failed to listen on 127.0.0.1:${port}: ${error.code || error.message}`);
  process.exit(1);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[web] listening on http://127.0.0.1:${port}`);
  console.log(`[web] proxying /api to configured API_BASE_URL`);
});
