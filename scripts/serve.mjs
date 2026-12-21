import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve(process.cwd());
const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const port = Number(portIndex >= 0 ? args[portIndex + 1] : process.env.PORT || 5173);
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json' };
const publicFiles = new Set(['index.html', 'styles.css', 'theme.css', 'font.css', 'app.js', 'interest.js', 'waitlist-model.js', 'market.js', 'cart-model.js', 'branded-url.js', 'catalog-data.js', 'catalog-model.js', 'config.js', 'schedule.js', 'translations.js', 'LICENSE-PHOTOS.md']);
http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    if(url.pathname==='/api/waitlist'){
      response.writeHead(request.method==='GET'?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});
      response.end(JSON.stringify(request.method==='GET'?{enabled:false}:{ok:false,error:'capture_unavailable'}));return;
    }
    if(['/api/waitlist/confirm','/api/waitlist/unsubscribe'].includes(url.pathname)){
      const action=url.pathname.split('/').at(-1);
      const {onRequest}=await import('../functions/api/waitlist/'+action+'.js');
      const result=await onRequest({request:new Request(new URL(url.pathname,'http://127.0.0.1:'+port),{method:request.method,headers:request.headers}),env:{}});
      response.writeHead(result.status,Object.fromEntries(result.headers));response.end(await result.text());return;
    }
    if (url.pathname === '/admin') { response.writeHead(302, { Location: '/admin/' }); response.end(); return; }
    const requested = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    const file = path.resolve(root, '.' + decodeURIComponent(requested));
    const relative = path.relative(root, file);
    if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep).some(part => part.startsWith('.'))) {
      response.writeHead(403); response.end('Forbidden'); return;
    }
    const generated = /^(?:categories\/[a-z-]+|shop|cart)\/index[.]html$/.test(relative);
    if (!publicFiles.has(relative) && !relative.startsWith('assets' + path.sep) && !relative.startsWith('admin' + path.sep) && !generated) {
      response.writeHead(404); response.end('Not found'); return;
    }
    const served = generated ? path.join(root,'generated',relative) : file;
    if (!(await stat(served)).isFile()) throw new Error('Not a file');
    response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    response.end(await readFile(served));
  } catch { response.writeHead(404); response.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log('Shoresh storefront: http://localhost:' + port));
