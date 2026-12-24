import test from 'node:test';
import assert from 'node:assert/strict';
import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

test('Preview and production builds isolate the review page and owner studio', { timeout: 30000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'shoresh-contact-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = fileURLToPath(new URL('../', import.meta.url));
  await cp(source, root, { recursive: true, filter: path => !['.git', '.wrangler', 'dist', 'generated', 'node_modules', 'output'].includes(relative(source, path).split(sep)[0]) });
  for (const branch of ['review-direct-email', 'main']) {
    const result = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: root, env: { ...process.env, CF_PAGES_BRANCH: branch }, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const review = join(root, 'dist/contact-review/index.html');
    const studio = join(root, 'dist/admin/settings.json');
    await assert.rejects(access(studio));
    assert.match(await readFile(join(root, 'dist/index.html'), 'utf8'), /content="noindex,nofollow"/);
    assert.match(await readFile(join(root, 'dist/cart/index.html'), 'utf8'), /data-i18n="exampleCheckout"/);
    assert.match(await readFile(join(root, 'dist/categories/cheese/index.html'), 'utf8'), /content="noindex,nofollow"/);
    if (branch === 'main') {
      await assert.rejects(access(review));
    } else {
      assert.match(await readFile(review, 'utf8'), /content="noindex,nofollow"/);
    }
  }
});

test('Source preview serves generated review HTML while excluding templates and owner paths', { timeout: 15000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'shoresh-contact-server-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'generated/contact-review'), { recursive: true });
  await mkdir(join(root, 'admin'), { recursive: true });
  await writeFile(join(root, 'generated/contact-review/index.html'), '<h1>REVIEW_FIXTURE</h1>');
  await writeFile(join(root, 'contact-review.html'), 'PRIVATE_TEMPLATE');
  await writeFile(join(root, 'admin/index.html'), 'OWNER_STUDIO_FIXTURE');
  for (const branch of ['review-direct-email', 'main']) {
    const reservation = createServer();
    reservation.listen(0, '127.0.0.1');
    await once(reservation, 'listening');
    const port = reservation.address().port;
    await new Promise(resolve => reservation.close(resolve));
    const child = spawn(process.execPath, [fileURLToPath(new URL('../scripts/serve.mjs', import.meta.url)), '--port', String(port)], { cwd: root, env: { ...process.env, CF_PAGES_BRANCH: branch }, stdio: ['ignore', 'pipe', 'pipe'] });
    t.after(() => child.kill('SIGTERM'));
    await once(child.stdout, 'data');
    for (const path of ['/contact-review/', '/contact-review/index.html']) {
      const response = await fetch('http://127.0.0.1:' + port + path);
      assert.equal(response.status, branch === 'main' ? 404 : 200, path);
      if (branch !== 'main') assert.match(await response.text(), /REVIEW_FIXTURE/);
    }
    assert.equal((await fetch('http://127.0.0.1:' + port + '/contact-review.html')).status, 404);
    for (const path of ['/admin/', '/%61dmin/', '//admin/index.html', '/%61dmin/index.html']) {
      assert.equal((await fetch('http://127.0.0.1:' + port + path)).status, 404, path);
    }
    child.kill('SIGTERM');
  }
});
