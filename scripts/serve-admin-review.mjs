import http from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { localD1 } from './local-d1.mjs';
import { onRequest } from '../functions/api/admin/requests.js';
import { onRequest as businesses } from '../functions/api/admin/businesses.js';
import { onRequest as publish } from '../functions/api/admin/publish.js';

const root = path.resolve('dist');
const port = Number(process.env.PORT || 5186);
const localOrigin = 'http://127.0.0.1:' + port;
const apiOrigin = 'https://review-admin-workflow.shoresh-israel.pages.dev';
await mkdir('.wrangler', { recursive: true });
const db = localD1('.wrangler/admin-review.sqlite');
if (!db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name = 'joining_requests'").get()) {
  db.sqlite.exec(await readFile('migrations/0001_joining_workflow.sql', 'utf8'));
}
if (!db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name = 'businesses'").get()) {
  db.sqlite.exec(await readFile('migrations/0002_business_drafts.sql', 'utf8'));
}
// Upgrade path: add business_type to an existing joining_requests table (column guard, not table guard).
if (!db.sqlite.prepare("PRAGMA table_info(joining_requests)").all().some(column => column.name === 'business_type')) {
  db.sqlite.exec(await readFile('migrations/0003_add_business_type.sql', 'utf8'));
}
const routes = { '/api/admin/requests': onRequest, '/api/admin/businesses': businesses, '/api/admin/publish': publish };
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
http.createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, localOrigin);
    if (routes[url.pathname]) {
      const headers = new Headers();
      for (const [key, value] of Object.entries(incoming.headers)) if (value !== undefined) headers.set(key, String(value));
      // This loopback-only server normalizes its development origin; production keeps exact HTTPS checks.
      if (headers.get('Origin') === localOrigin) headers.set('Origin', apiOrigin);
      const method = incoming.method;
      const request = new Request(apiOrigin + url.pathname + url.search, { method, headers,
        ...(['GET', 'HEAD'].includes(method) ? {} : { body: Readable.toWeb(incoming), duplex: 'half' }) });
      const response = await routes[url.pathname]({ request, env: { ADMIN_WORKFLOW_ENABLED: 'true',
        BUSINESS_WORKFLOW_ENABLED: 'true', BUSINESS_PUBLISH_ENABLED: 'false', ADMIN_PUBLIC_ORIGIN: apiOrigin, JOINING_DB: db } });
      outgoing.writeHead(response.status, Object.fromEntries(response.headers)); outgoing.end(await response.text()); return;
    }
    if (url.pathname.startsWith('/api/')) {
      outgoing.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      outgoing.end(JSON.stringify({ enabled: false, ok: false, error: 'capture_unavailable' })); return;
    }
    const requested = decodeURIComponent(url.pathname);
    const file = path.resolve(root, '.' + (requested.endsWith('/') ? requested + 'index.html' : requested));
    const relative = path.relative(root, file);
    if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep).some(part => part.startsWith('.')) || !(await stat(file)).isFile()) {
      outgoing.writeHead(404); outgoing.end('Not found'); return;
    }
    outgoing.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
    outgoing.end(await readFile(file));
  } catch { outgoing.writeHead(503); outgoing.end('Review unavailable'); }
}).listen(port, '127.0.0.1', () => console.log('Private admin local review: ' + localOrigin + '/manage/ (no live email; local SQLite)'));
