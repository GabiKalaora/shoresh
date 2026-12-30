import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { storeConfig } from '../config.js';
const root = path.resolve(process.cwd());
const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const port = Number(portIndex >= 0 ? args[portIndex + 1] : process.env.PORT || 5173);
const preview = process.env.CF_PAGES_BRANCH && process.env.CF_PAGES_BRANCH !== 'main';
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json' };
const publicFiles = new Set(['index.html', 'styles.css', 'theme.css', 'font.css', 'app.js', 'contact-model.js', 'contact-dialog.js', 'presentation-model.js', 'market.js', 'business-data.js', 'cart-model.js', 'branded-url.js', 'catalog-data.js', 'catalog-model.js', 'config.js', 'schedule.js', 'translations.js', 'LICENSE-PHOTOS.md']);
http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url.replace(/^\/+/, '/'), 'http://localhost');
    const pathname = path.posix.normalize(decodeURIComponent(url.pathname));
    if ((preview || storeConfig.presentationMode) && (pathname === '/admin' || pathname.startsWith('/admin/'))) {
      response.writeHead(404); response.end('Not found'); return;
    }
    if(url.pathname==='/api/contact'){
      response.writeHead(request.method==='GET'?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});
      response.end(JSON.stringify(request.method==='GET'?{enabled:false}:{ok:false,error:'capture_unavailable'}));return;
    }
    if (!storeConfig.presentationMode && url.pathname === '/admin') { response.writeHead(302, { Location: '/admin/' }); response.end(); return; }
    const requested = pathname.endsWith('/') ? pathname + 'index.html' : pathname;
    const file = path.resolve(root, '.' + requested);
    const relative = path.relative(root, file);
    if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep).some(part => part.startsWith('.'))) {
      response.writeHead(403); response.end('Forbidden'); return;
    }
    const generated = /^(?:categories\/[a-z-]+|shop|cart|for-producers)\/index[.]html$/.test(relative) || (preview && relative === 'contact-review/index.html');
    if (!publicFiles.has(relative) && !relative.startsWith('assets' + path.sep) && !relative.startsWith('admin' + path.sep) && !generated) {
      response.writeHead(404); response.end('Not found'); return;
    }
    const served = generated ? path.join(root,'generated',relative) : file;
    if (!(await stat(served)).isFile()) throw new Error('Not a file');
    response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    response.end(await readFile(served));
  } catch { response.writeHead(404); response.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log('Shoresh storefront: http://localhost:' + port));
