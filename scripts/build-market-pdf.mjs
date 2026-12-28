import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const relations = path.join(root, 'customer-relations');
const report = await readFile(path.join(relations, 'MARKET_RESEARCH_JUDEAN_GUSH_HE.md'), 'utf8');
const body = report.replace(/^---\n[\s\S]*?\n---\n/, '');
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const plain = value => value.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1').replace(/\*\*|`/g, '').trim();
const inline = value => escape(value)
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, label, href) => {
    const url = new URL(href.replaceAll('&amp;', '&'), 'https://github.com/GabiKalaora/shoresh/blob/main/customer-relations/');
    return ['https:', 'http:'].includes(url.protocol) ? '<a href="' + escape(url.href) + '">' + label + '</a>' : match;
  })
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code dir="ltr">$1</code>');
const headings = {
  'משקים ומזון במטה יהודה': 'משקים ומזווה במטה יהודה', 'גוש עציון: מזון וחנויות': 'גוש עציון',
  'מאפיות, מתוקים וקמעונאות נוספת': 'מאפיות, קפה, מתוקים וחנויות', 'יקבים ומשקאות': 'יקבים ומשקאות',
};
const sections = body.split(/^## /m).slice(1).map(value => ({ title: value.slice(0, value.indexOf('\n')).trim(), text: value.slice(value.indexOf('\n') + 1) }));
const leads = sections.filter(section => headings[section.title]).flatMap(section => section.text.split('\n').filter(line => /^\| M\d\d \|/.test(line)).map(line => {
  const fields = line.split('|').slice(1, -1).map(value => value.trim());
  if (fields.length !== 5) throw new Error('Invalid market row');
  const [id, name, products, channel, source] = fields;
  const urls = [...source.matchAll(/\[[^\]]+\]\((https?:\/\/[^)]+)\)/g)].map(match => match[1]);
  if (!urls.length) throw new Error('Market source missing: ' + id);
  return { id, name, products, channel, source, urls, grade: source.split(':')[0], sector: headings[section.title] };
}));
if (leads.length !== 66 || new Set(leads.map(lead => lead.id)).size !== 66 || leads.some((lead, index) => lead.id !== 'M' + String(index + 1).padStart(2, '0'))) throw new Error('Expected exactly 66 unique market candidates');

const contacts = {
  M01: ['050-5535355', 'https://m-aloni.co.il/צור-קשר/', 'A'],
  M02: ['052-4630888', 'https://mush-room.co.il/צור-קשר/', 'A'],
  M03: ['050-2268612', 'https://yarookale.co.il/צרו-קשר/', 'A'],
  M04: ['058-4447793', 'https://www.kaima.org.il/sayhello', 'A'],
  M05: ['052-3248856', 'https://eitansgarden.webdev.co.il/shop/home/', 'A'],
  M06: ['050-3412360', 'https://www.havivian.co.il/index.php?route=information/forms&form_id=3', 'A'],
  M07: ['054-2473990 / 08-6102876', 'https://www.izapzizadairy.com/contact', 'A'],
  M08: ['054-7557821', 'https://shimshonfarm.co.il/page5.asp', 'A'],
  M09: ['054-4577720', 'https://tour-yehuda.org.il/business/פטל-ארץ-משק-שגיא-מושב-תעוז/', 'B'],
  M10: ['052-3275527', 'https://tour-yehuda.org.il/business/736/', 'B'],
  M11: ['077-5155905', 'https://zuk-farm.co.il/צור-קשר/', 'A'],
  M12: ['054-2479336 / 054-4926594', 'https://tour-yehuda.org.il/153/', 'B, תיעוד 2024'],
  M14: ['02-5453397', 'https://tour-yehuda.org.il/business/1030/', 'B'],
  M15: ['054-5987231', 'https://tour-yehuda.org.il/business/1096/', 'B'],
  M16: ['02-5337120 / 050-9954040', 'https://luiza.co.il/contact/', 'A'],
  M21: ['02-9932345', 'https://www.talcake.com/contact', 'A'],
};

const csv = value => '"' + String(value).replaceAll('"', '""') + '"';
const rows = [['id', 'business_location', 'sector', 'products_and_role', 'public_channel_and_fit', 'source_grade', 'source_urls', 'public_phone', 'public_contact_url', 'contact_source_grade', 'verification_gap'],
  ...leads.map(lead => [lead.id, plain(lead.name), lead.sector, plain(lead.products), plain(lead.channel), plain(lead.grade), lead.urls.join(' ; '),
    contacts[lead.id]?.[0] || '', contacts[lead.id]?.[1] || lead.urls[0], contacts[lead.id]?.[2] || '', plain(lead.source)])];
await writeFile(path.join(relations, 'MARKET_LEADS_JUDEAN_GUSH.csv'), '\ufeff' + rows.map(row => row.map(csv).join(',')).join('\n') + '\n');

function markdown(text) {
  const lines = text.split('\n'); let html = '', list = '';
  const close = () => { if (list) { html += '</' + list + '>'; list = ''; } };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line) { close(); continue; }
    if (line.startsWith('|') && /^\|[\s:|\-]+\|$/.test(lines[index + 1]?.trim() || '')) {
      close(); const cells = value => value.split('|').slice(1, -1).map(cell => cell.trim());
      html += '<table><thead><tr>' + cells(line).map(cell => '<th>' + inline(cell) + '</th>').join('') + '</tr></thead><tbody>'; index++;
      while (lines[index + 1]?.trim().startsWith('|')) { index++; html += '<tr>' + cells(lines[index]).map(cell => '<td>' + inline(cell) + '</td>').join('') + '</tr>'; }
      html += '</tbody></table>'; continue;
    }
    const heading = line.match(/^(#{1,3}) (.+)$/);
    if (heading) { close(); html += '<h' + (heading[1].length + 1) + '>' + inline(heading[2]) + '</h' + (heading[1].length + 1) + '>'; continue; }
    const bullet = line.match(/^(?:- |\d+\. )(.+)$/);
    if (bullet) { const type = /^\d/.test(line) ? 'ol' : 'ul'; if (list !== type) { close(); html += '<' + type + '>'; list = type; } html += '<li>' + inline(bullet[1]) + '</li>'; continue; }
    close(); html += '<p>' + inline(line) + '</p>';
  }
  close(); return html;
}

const priority = new Set(['M01', 'M02', 'M03', 'M04', 'M17', 'M18', 'M19', 'M35', 'M44', 'M48', 'M65', 'M66']);
const extra = { id: 'M67', name: '**מבשלת גוש עציון / GEB, כפר עציון, לול 6**', sector: headings['יקבים ומשקאות'],
  products: 'מועמד משקאות נוסף באימות חלקי; האתר ורישום תיירות מאמתים עסק בירה. קטלוג נוכחי ונפחי מוצרים לא אומתו.',
  channel: 'אתר מותג עם הזמנה בוואטסאפ ורישום תיירות. לא נכלל במניין 66 המועמדים הראשיים.',
  grade: 'A+B, אימות מוצר חלקי', urls: ['https://gushetzionbrewstillery.com/', 'https://etziontour.org.il/item/מבשלת-גוש-עציון/'],
  source: 'לא להסיק מותגים, נפחים או מקום בישול מרישום השקה היסטורי. נדרשת בדיקה מסחרית ישירה.' };
const groups = Object.values(headings).map(sector => ({ sector, leads: leads.filter(lead => lead.sector === sector) }));
groups.at(-1).leads.push(extra);
function card(lead) {
  return '<article class="business-card" id="business-' + lead.id + '"><div class="card-top"><span class="identifier" dir="ltr">' + lead.id + '</span><span class="grade">' + inline(lead.grade) + '</span>'
    + (priority.has(lead.id) ? '<span class="priority">עדיפות ראשונה לבירור</span>' : '<span class="pending">מועמד לבירור · לא שותף מאושר</span>') + '</div>'
    + '<h3>' + inline(lead.name) + '</h3><dl><dt>מוצרים ותפקיד</dt><dd>' + inline(lead.products) + '</dd><dt>ערוץ והתאמה</dt><dd>' + inline(lead.channel)
    + '</dd><dt>אימות ופערים</dt><dd>' + inline(lead.source) + '</dd><dt>מקורות וקשר ציבורי</dt><dd class="source-links">'
    + lead.urls.map((url, index) => '<a href="' + escape(url) + '"><bdi dir="ltr">' + escape(new URL(url).hostname.replace(/^www\./, '')) + '</bdi> · מקור ' + (index + 1) + '</a>').join(' · ')
    + '</dd><dt>פרטי קשר ציבוריים</dt><dd>' + (contacts[lead.id]
      ? '<bdi dir="ltr">' + escape(contacts[lead.id][0]) + '</bdi> · <a href="' + escape(contacts[lead.id][1]) + '">מקור קשר ' + escape(contacts[lead.id][2]) + '</a>'
      : 'מספר טלפון לא אומת; השתמשו בדף העסק או במקור המקושר.')
    + '</dd></dl><div class="next-action"><strong>לפני צירוף:</strong> לאמת פעילות ומוצר, הסכמה למכירה דרך שורש, מחיר מסחרי, אריזה וזמני אספקה. מקור ותנאי אחסון נבדקים לכל מוצר.</div><div class="notes">איש קשר / פעולה הבאה: ____________________________________</div></article>';
}
const profiles = groups.map(group => {
  let result = '';
  for (let index = 0; index < group.leads.length; index += 2) result += '<section class="business-page"><div class="page-heading"><span>שורש · תיקי מועמדים לצירוף</span><h2>' + escape(group.sector) + '</h2></div>'
    + '<div class="business-pair">' + group.leads.slice(index, index + 2).map(card).join('') + '</div></section>';
  return result;
}).join('');
const indexTable = '<section class="chapter"><h2>מפתח כל העסקים</h2><p>66 מועמדים ראשיים ועוד מועמד משקאות באימות חלקי. המזהים משותפים ל־PDF, לדוח ולקובץ CSV.</p><table><thead><tr><th>מזהה</th><th>עסק ומיקום</th><th>תחום</th><th>אימות</th></tr></thead><tbody>'
  + [...leads, extra].map(lead => '<tr><td><a href="#business-' + lead.id + '" dir="ltr">' + lead.id + '</a></td><td>' + inline(lead.name) + '</td><td>' + escape(lead.sector) + '</td><td>' + inline(lead.grade) + '</td></tr>').join('') + '</tbody></table></section>';
const onboarding = `<section class="chapter"><p class="eyebrow">לקראת פגישת היכרות</p><h2>צירוף עסק: מה צריך לקבל ולהחליט</h2>
  <p>שלושה תפקידים שונים: יצרן/מגדל, קמעונאי משלים ונקודת איסוף. לא כל חווה תיירותית היא ספק מזון, ולא כל מעדנייה מייצרת את מוצריה. בחרו תפקיד עם העסק, לא מתוך המדריך בלבד.</p>
  <p>מספרי קשר נכללים רק כשנקראו במקור עסקי או תיירותי מזוהה. הם לא נבדקו בשיחה; מקור B, ובפרט תיעוד 2024, מחייב אימות מחדש. בהיעדר מספר מאומת מופיע קישור למקור, ולא מספר משוער.</p>
  <table><thead><tr><th>שלב</th><th>מידע או מסמך נדרש</th><th>תנאי להמשך</th></tr></thead><tbody>
  <tr><td>היכרות</td><td>פעילות נוכחית, מי מייצר כל מוצר, ערוץ מסחרי, איש קשר עסקי</td><td>הסכמה מפורשת לבחון עבודה עם שורש</td></tr>
  <tr><td>מוצר</td><td>SKU, משקל נטו, מרכיבים, אלרגנים, תווית, רישוי וכשרות רלוונטיים, מקור גידול/ייצור</td><td>נתונים מאומתים ולא טקסט שיווקי בלבד</td></tr>
  <tr><td>מסחר</td><td>מחיר סיטונאי/עמלה, מסים, מינימום, חשבונית, אשראי, החזרות וביטולים</td><td>סיכום כתוב; מחיר הריטייל אינו מחיר ספק</td></tr>
  <tr><td>תפעול</td><td>יום הכנה/קטיף, חלון איסוף, אריזה, טמפרטורה, חיי מדף, נפחים ותחליפים</td><td>מסלול מעשי עם חלוקת אחריות מוסכמת</td></tr>
  <tr><td>פרסום</td><td>שם/סיפור מאושרים, תמונות מורשות, תיאורי מוצר ותרגומים, מחיר סופי</td><td>אישור עסק לפני פרסום ציבורי</td></tr>
  <tr><td>פיילוט</td><td>מבחר קטן, תקופת ניסיון, יום חלוקה ודרך למדוד פחת/זמן/תרומה</td><td>הרחבה רק לאחר תוצאות, לא לפי מספר הלידים</td></tr>
  </tbody></table><h3>פתיחת השיחה</h3><blockquote>״שורש בונה סל משותף של תוצרת אזורית. אנחנו רוצים לבדוק פיילוט קטן עם מעט מוצרים והזמנות מתוזמנות. מה אתם מייצרים או מוכרים כיום, ואיך יכולה לעבוד אספקה מרוכזת?״</blockquote>
  <h3>מה לא להבטיח בשיחה הראשונה</h3><p>אין להבטיח נפח מכירות, בלעדיות, מחיר נמוך מהחנות, שילוח יומי, כשרות או אספקה רציפה לפני שנבדקו. אין להציג עסק ברשימה כשותף קיים.</p>
  <h3>תיעוד בניהול שורש</h3><p>לאחר הסכמת העסק: בקשה חדשה → שיחת היכרות → מתאים לפיילוט → עסק מאושר → פרופיל פרטי → טיוטת מוצר → אישור תוכן → פרסום מפורש. המחקר אינו מוכנס אוטומטית למסד הבקשות או לקטלוג.</p>
  <div class="worksheet"><h3>דף החלטה קצר לפגישה</h3><p>עסק / מזהה: ____________________ תאריך: ______________</p><p>תפקיד מוצע: יצרן / קמעונאי / איסוף</p><p>3 מוצרים להתחלה: ____________________________________</p><p>מסמכים ומידע חסרים: __________________________________</p><p>מחיר ומינימום מסחרי: __________________________________</p><p>יום הכנה ואיסוף / תנאי אחסון: __________________________</p><p>מי אחראי למשלוח, קירור, פחת ושירות: ____________________</p><p>הפעולה הבאה ומועד: __________________________________</p></div></section>`;

const fontHebrew = (await readFile(path.join(root, 'assets/shoresh-type-10.woff2'))).toString('base64');
const fontLatin = (await readFile(path.join(root, 'assets/shoresh-type-14.woff2'))).toString('base64');
const css = `@font-face{font-family:Heebo;src:url(data:font/woff2;base64,${fontHebrew});font-weight:100 900;unicode-range:U+0590-05FF,U+20AA,U+FB1D-FB4F}
 @font-face{font-family:Heebo;src:url(data:font/woff2;base64,${fontLatin});font-weight:100 900;unicode-range:U+0000-00FF,U+2000-206F}
 @page{size:A4;margin:12mm 12mm 16mm}*{box-sizing:border-box}html{direction:rtl}body{margin:0;color:#2c4437;font-family:Heebo,Arial,sans-serif;font-size:10.5pt;line-height:1.55;background:#fffdf8}
 h1,h2,h3,p{margin-top:0}h1{font-size:34pt;line-height:1.25}h2{font-size:19pt;line-height:1.35;margin:5mm 0 4mm}h3{font-size:13pt;line-height:1.35;margin-bottom:3mm}a{color:#2c4437;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}code{font-size:9pt;overflow-wrap:anywhere}
 .cover{height:260mm;display:flex;flex-direction:column;justify-content:space-between;break-after:page;padding:12mm 5mm;background:#f7f4ed;border:1px solid #dce1d3;border-radius:6mm}.brand{font-size:30pt;letter-spacing:1pt}.eyebrow{font-size:9pt;color:#8d533d}.cover h1{max-width:155mm}.cover .subtitle{font-size:16pt}.metrics{display:flex;gap:10mm;margin:8mm 0}.metrics div{border-top:1px solid #a6b095;padding-top:4mm;flex:1}.metrics strong{font-size:30pt;display:block}.cover-note{padding:5mm;background:#fffdf8;border-radius:3mm;font-size:10pt}
 .chapter{break-before:page}.research h2{break-after:avoid}.research h3{break-after:avoid}p,li{orphans:3;widows:3}ul,ol{padding-right:6mm}li{margin-bottom:2mm}table{border-collapse:collapse;width:100%;font-size:9pt;margin:4mm 0 7mm;table-layout:fixed}th,td{border:1px solid #dce1d3;padding:2.2mm;vertical-align:top;overflow-wrap:anywhere}th{background:#ebeee3;text-align:right;font-weight:600}thead{display:table-header-group}tr{break-inside:avoid}blockquote{border-right:3px solid #ad6044;margin:4mm 0;padding:3mm 5mm;background:#f7f4ed}.worksheet{padding:5mm;border:1px solid #dce1d3;border-radius:3mm;break-inside:avoid}.worksheet p{margin-bottom:5mm}
 .business-page{break-before:page;height:265mm}.page-heading{height:14mm;border-bottom:1px solid #dce1d3;margin-bottom:4mm;display:flex;justify-content:space-between;align-items:center;gap:4mm;font-size:9pt}.page-heading h2{font-size:15pt;margin:0}.business-pair{display:grid;gap:5mm}.business-card{height:120mm;border:1px solid #dce1d3;border-radius:4mm;padding:4mm;background:#fffdf8;break-inside:avoid;font-size:9.5pt;line-height:1.5}.card-top{display:flex;flex-wrap:wrap;gap:2mm;align-items:center;margin-bottom:3mm;font-size:8pt}.identifier{background:#2c4437;color:white;border-radius:2mm;padding:1mm 2mm}.grade{background:#ebeee3;border-radius:2mm;padding:1mm 2mm}.priority{color:#955334}.pending{color:#626c60}.business-card h3{font-size:13pt}.business-card dl{margin:0}.business-card dt{font-size:8pt;color:#626c60;margin-top:2mm}.business-card dd{margin:0}.source-links{font-size:8pt}.next-action{margin-top:3mm;border-top:1px solid #dce1d3;padding-top:2mm;font-size:8.5pt}.notes{font-size:8pt;color:#626c60;margin-top:3mm}`;
const cover = `<section class="cover"><div class="brand" dir="ltr">SHORESH <span style="color:#ad6044">.</span></div><div><p class="eyebrow">סקר שוק ותיק מועמדים לצירוף</p><h1>מקומות טובים.<br>שותפים אפשריים.</h1><p class="subtitle">הרי יהודה · גוש עציון · ירושלים והסביבה</p><div class="metrics"><div><strong>66</strong>מועמדים ראשיים</div><div><strong>31</strong>תצפיות מחיר לצרכן</div><div><strong>4</strong>קבוצות מחקר</div></div><p>כולל מועמד משקאות נוסף באימות חלקי, מקורות וקישורים, סדר עדיפויות וצ׳ק־ליסט לפגישות.</p></div><div class="cover-note"><strong>בדיקת מקורות: 28.12.2026.</strong><br>לשימוש בהכנת שיחות ופיילוט. הרשימה אינה אישור לפעילות נוכחית, זמינות, כשרות, תנאי אספקה או שותפות. לא בוצעה פנייה לעסקים.</div></section>`;
const research = sections.filter(section => !headings[section.title]).map(section => '<h2>' + escape(section.title) + '</h2>' + markdown(section.text)).join('');
const html = '<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>שורש — סקר שוק וצירוף עסקים</title><style>' + css + '</style></head><body>'
  + cover + '<section class="research">' + research + '</section>' + onboarding + indexTable + profiles + '</body></html>';
const htmlFile = path.join(relations, 'MARKET_ONBOARDING_HE.html');
const pdfFile = path.join(relations, 'SHORESH_MARKET_ONBOARDING_HE.pdf');
await writeFile(htmlFile, html);
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await page.route('https://**', route => route.abort());
  await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const validation = await page.evaluate(() => ({ cards: document.querySelectorAll('.business-card').length,
    clipped: [...document.querySelectorAll('.business-card')].filter(card => card.scrollHeight > card.clientHeight + 2).map(card => card.id),
    links: [...document.querySelectorAll('a[href^="https:"]')].map(link => link.href), hebrewFont: document.fonts.check('12px Heebo', 'שורש') }));
  if (validation.cards !== 67 || validation.clipped.length || !validation.hebrewFont) throw new Error('PDF layout validation failed: ' + JSON.stringify(validation));
  await page.pdf({ path: pdfFile, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: '<div></div>', footerTemplate: '<div style="font-family:Arial;font-size:8px;width:100%;padding:0 12mm;display:flex;justify-content:space-between;color:#626c60"><span dir="rtl">שורש · מחקר מקורות ציבוריים · 28.12.2026</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
    margin: { top: '12mm', bottom: '16mm', left: '12mm', right: '12mm' } });
  console.log(JSON.stringify({ pdf: pdfFile, html: htmlFile, csv: path.join(relations, 'MARKET_LEADS_JUDEAN_GUSH.csv'), candidates: leads.length,
    additionalCandidate: 1, cards: validation.cards, publicSourceLinks: validation.links.length, hebrewFontLoaded: validation.hebrewFont, clippedCards: validation.clipped }));
} finally { if (browser) await browser.close(); }
