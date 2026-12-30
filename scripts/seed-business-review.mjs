import { mkdir, readFile } from 'node:fs/promises';
import { localD1 } from './local-d1.mjs';
import { captureJoiningRequest } from '../joining-workflow-store.js';

await mkdir('.wrangler', { recursive: true });
const db = localD1('.wrangler/admin-review.sqlite');
try {
  for (const [table, file] of [['joining_requests', '0001_joining_workflow.sql'], ['businesses', '0002_business_drafts.sql']]) {
    if (!db.sqlite.prepare('SELECT name FROM sqlite_master WHERE name = ?').get(table)) db.sqlite.exec(await readFile('migrations/' + file, 'utf8'));
  }
  if (!db.sqlite.prepare('PRAGMA table_info(joining_requests)').all().some(column => column.name === 'business_type')) {
    db.sqlite.exec(await readFile('migrations/0003_add_business_type.sql', 'utf8'));
  }
  const id = 'b'.repeat(64);
  await captureJoiningRequest(db, { audience: 'producer', business: 'משק פיקטיבי לסקירה', location: 'אזור לדוגמה',
    productTypes: ['honey', 'produce'], name: 'איש קשר פיקטיבי', email: 'review@example.invalid', phone: '',
    message: 'בקשת בדיקה פיקטיבית בלבד. אין לשלוח הודעות או לפרסם למאגר האמיתי.' }, 'he', 'contact-join/' + id);
  const now = new Date().toISOString();
  db.batch([
    db.prepare("INSERT INTO joining_events(request_id,from_status,to_status,note,actor,created_at) SELECT id,status,'approved','Local synthetic fixture only','local-demo',? FROM joining_requests WHERE id=? AND status='new'").bind(now, id),
    db.prepare("UPDATE joining_requests SET status='approved',version=version+1,updated_at=? WHERE id=? AND status='new'").bind(now, id),
  ]);
  console.log('Synthetic approved request prepared in local SQLite only. No cloud database, GitHub or email was accessed.');
} finally { db.sqlite.close(); }
