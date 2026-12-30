import { mkdir, copyFile, cp, rm, readFile, writeFile } from 'node:fs/promises';
import { storeConfig } from '../config.js';
import { isCheckoutReady } from '../schedule.js';
import { syncFallbackCopy } from './sync-copy.mjs';
await syncFallbackCopy();
const preview = process.env.CF_PAGES_BRANCH && process.env.CF_PAGES_BRANCH !== 'main';
const workflow = process.env.ADMIN_WORKFLOW_BUILD === 'true';
const files = ['index.html', 'styles.css', 'theme.css', 'font.css', 'app.js', 'contact-model.js', 'contact-dialog.js', 'presentation-model.js', 'market.js', 'business-data.js', 'cart-model.js', 'branded-url.js', 'catalog-data.js', 'catalog-model.js', 'config.js', 'schedule.js', 'translations.js'];
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
for (const file of files) await copyFile(file, 'dist/' + file);
for (const folder of ['categories','shop','cart','for-producers']) await cp('generated/'+folder,'dist/'+folder,{recursive:true});
if (preview) await cp('generated/contact-review', 'dist/contact-review', { recursive: true });
await cp('assets', 'dist/assets', { recursive: true, filter: file => !file.endsWith('.jpg') });
if (!preview && !storeConfig.presentationMode) await cp('admin', 'dist/admin', { recursive: true });
if (workflow) {
  await cp('manage', 'dist/manage', { recursive: true });
  await copyFile('joining-workflow-model.js', 'dist/joining-workflow-model.js');
  await copyFile('business-model.js', 'dist/business-model.js');
  await cp('admin', 'dist/admin', { recursive: true });
  const settings = JSON.parse(await readFile('admin/settings.json', 'utf8'));
  await writeFile('dist/admin/settings.json', JSON.stringify({ ...settings, catalogWritesEnabled: !preview }, null, 2) + '\n');
}
await copyFile('_headers', 'dist/_headers');
await copyFile('LICENSE-PHOTOS.md', 'dist/LICENSE-PHOTOS.md');
if (storeConfig.publicOrigin) {
  const origin = new URL(storeConfig.publicOrigin);
  if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error('Use a public HTTPS storefront URL');
  const canonical = origin.origin + '/';
  const html = await readFile('dist/index.html', 'utf8');
  const metadata = preview || storeConfig.presentationMode ? '<meta name="robots" content="noindex,nofollow">' : '<link rel="canonical" href="' + canonical + '">\n  <meta property="og:url" content="' + canonical + '">';
  await writeFile('dist/index.html', html.replace('</head>', metadata + '\n</head>'));
}
console.log('Static site built in dist/ — no runtime dependencies.');
const catalog = JSON.parse(await readFile('content/products.json', 'utf8'));
for (const product of catalog.products.filter(product => product.published)) {
  if (!isCheckoutReady(product, storeConfig)) console.log(product.id + ': preview mode; configure payment and delivery collection before launch.');
}
