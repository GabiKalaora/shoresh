// Producer personas are fictional presentation examples, not actual SHORESH suppliers.
import { businesses } from './business-data.js';
export const categories = [
  { id: 'all', he: 'הכול', en: 'All' },
  { id: 'oliveOil', he: 'שמנים', en: 'Oils', featured: true, image: './assets/olive-oil.webp', description: { he: 'מהזית, אל המטבח שלכם', en: 'From the olive grove to your kitchen' } },
  { id: 'cheese', he: 'גבינות', en: 'Cheese', featured: true, image: './assets/fresh-cheese.webp', description: { he: 'טריות, בשלות ומלאות אופי', en: 'Fresh, matured and full of character' } },
  { id: 'wine', he: 'יינות', en: 'Wine', featured: true, image: './assets/white-wine.webp', description: { he: 'אדום, לבן ורוזה מהאזור', en: 'Regional reds, whites and rosé' } },
  { id: 'produce', he: 'פירות וירקות', en: 'Fruit & Vegetables', featured: true, image: './assets/harvest-box.webp', description: { he: 'העונה בוחרת, אתם נהנים', en: 'Chosen by the season, enjoyed by you' } },
  { id: 'boxes', he: 'סלסלות ומארזים', en: 'Baskets & Boxes', featured: true, image: './assets/cheese-board.webp', description: { he: 'לשולחן, לפיקניק ולמתנה', en: 'For the table, a picnic or a gift' } },
  { id: 'bread', he: 'לחמים', en: 'Bread', featured: true, image: './assets/bread.webp', description: { he: 'מחמצת טובה, מהתנור לשולחן', en: 'Good sourdough, from oven to table' } },
  { id: 'honey', he: 'דבש', en: 'Honey', featured: true, image: './assets/honey.webp', description: { he: 'מתיקות טבעית, מהפריחה לצנצנת', en: 'Natural sweetness, from blossom to jar' } },
  { id: 'pickles', he: 'חמוצים וירקות כבושים', en: 'Pickles & Pickled Vegetables', featured: true, image: './assets/pickles-jars.webp', description: { he: 'קצת חמיצות, הרבה אופי', en: 'A little tang, plenty of character' } },
  { id: 'pantry', he: 'למזווה', en: 'Pantry' },
];
const slugs = { all: 'shop', oliveOil: 'oils', cheese: 'cheese', wine: 'wine', produce: 'fruit-vegetables', boxes: 'baskets-boxes', bread: 'bread', honey: 'honey', pickles: 'pickles', pantry: 'pantry' };
const subcategories = {
  cheese: [{id:'fresh',he:'גבינות טריות',en:'Fresh cheeses'},{id:'matured',he:'גבינות בשלות',en:'Matured cheeses'},{id:'selection',he:'מבחרי גבינות',en:'Cheese selections'}],
  oliveOil: [{id:'nabali',he:'נאבלי',en:'Nabali'},{id:'picual',he:'פיקואל',en:'Picual'},{id:'coratina',he:'קורטינה',en:'Coratina'},{id:'kitchen',he:'למטבח',en:'Kitchen bottles'}],
  wine: [{id:'red',he:'יין אדום',en:'Red wine'},{id:'white',he:'יין לבן',en:'White wine'},{id:'rose',he:'רוזה',en:'Rosé'}],
  produce: [{id:'vegetables',he:'ירקות ועלים',en:'Vegetables & greens'},{id:'fruit',he:'פירות העונה',en:'Seasonal fruit'},{id:'mushrooms',he:'פטריות',en:'Mushrooms'}],
  boxes: [{id:'harvest',he:'מארזי שדה',en:'Harvest boxes'},{id:'deli',he:'מארזי מעדנייה',en:'Deli boxes'},{id:'picnic',he:'סלסלות פיקניק',en:'Picnic baskets'},{id:'friday',he:'מארז שישי',en:'Friday Box'}],
  bread: [{id:'rustic',he:'מחמצת כפרית',en:'Rustic sourdough'},{id:'spelt',he:'כוסמין',en:'Spelt'}],
  honey: [{id:'wildflower',he:'פרחי בר',en:'Wildflower'},{id:'family',he:'למזווה המשפחתי',en:'Family pantry'}],
  pickles: [{id:'cucumbers',he:'מלפפונים',en:'Cucumbers'},{id:'mixed',he:'מבחר ירקות',en:'Mixed vegetables'},{id:'cabbage',he:'כרוב',en:'Cabbage'}],
};
for (const category of categories) { category.slug = slugs[category.id]; category.subcategories = subcategories[category.id] || []; }
export const categoryPath = id => id === 'all' ? './shop/' : './categories/' + slugs[id] + '/';
const demoProducers = [
  { id: 'brook-field', name: { he: 'משק נחל ושדה', en: 'Brook & Field Farm' }, location: { he: 'אזור גבעות לדוגמה', en: 'Example hill region' }, type: { he: 'מהשדה', en: 'Seasonal produce' }, description: { he: 'משק משפחתי בדיוני להדגמת מבחר ירקות, פירות ומארזי עונה.', en: 'A fictional family farm illustrating vegetables, fruit and seasonal boxes.' }, category: 'produce', fictional: true },
  { id: 'valley-dairy', name: { he: 'מחלבת נוף העמק', en: 'Valley View Dairy' }, location: { he: 'אזור עמק לדוגמה', en: 'Example valley region' }, type: { he: 'מהמחלבה', en: 'Goat dairy' }, description: { he: 'מחלבה בדיונית להדגמת גבינות עיזים טריות, גבינות בשלות ומבחרי אירוח.', en: 'A fictional dairy illustrating fresh goat cheeses, matured cheeses and sharing selections.' }, category: 'cheese', fictional: true },
  { id: 'stone-grain', name: { he: 'מאפיית אבן ושיבולת', en: 'Stone & Grain Bakery' }, location: { he: 'כפר לדוגמה', en: 'Example village' }, type: { he: 'מהמאפייה', en: 'Sourdough bakery' }, description: { he: 'מאפייה בדיונית להדגמת כיכרות מחמצת כפריות ולחמי כוסמין.', en: 'A fictional bakery illustrating rustic sourdough and spelt loaves.' }, category: 'bread', fictional: true },
  { id: 'forest-shade', name: { he: 'פטריות צל היער', en: 'Forest Shade Mushrooms' }, location: { he: 'שולי יער לדוגמה', en: 'Example woodland edge' }, type: { he: 'פטריות גורמה', en: 'Gourmet mushrooms' }, description: { he: 'חוות פטריות בדיונית להדגמת מארזי פטריות למטבח הביתי.', en: 'A fictional mushroom farm illustrating mushroom packs for home cooking.' }, category: 'produce', fictional: true },
  { id: 'green-branch', name: { he: 'בית בד ענף ירוק', en: 'Green Branch Olive Press' }, location: { he: 'גבעות זיתים לדוגמה', en: 'Example olive hills' }, type: { he: 'מבית הבד', en: 'Olive press' }, description: { he: 'בית בד בדיוני להדגמת שמני זית מזנים שונים ובקבוקים למטבח.', en: 'A fictional olive press illustrating varietal oils and kitchen bottles.' }, category: 'oliveOil', fictional: true },
  { id: 'vineyard-trail', name: { he: 'יקב שביל הכרם', en: 'Vineyard Trail Winery' }, location: { he: 'שביל כרמים לדוגמה', en: 'Example vineyard trail' }, type: { he: 'מהכרם', en: 'Winery' }, description: { he: 'יקב בדיוני להדגמת יינות אדומים, לבנים ורוזה לשולחן ולאירוח.', en: 'A fictional winery illustrating red, white and rosé wines for dining and sharing.' }, category: 'wine', fictional: true },
  { id: 'village-table', name: { he: 'מעדניית שולחן הכפר', en: 'Village Table Deli' }, location: { he: 'מרכז כפר לדוגמה', en: 'Example village centre' }, type: { he: 'מהמעדנייה', en: 'Deli' }, description: { he: 'מעדנייה בדיונית להדגמת מארזי אירוח וצנצנות ירקות כבושים.', en: 'A fictional deli illustrating sharing boxes and jars of pickled vegetables.' }, category: 'boxes', fictional: true },
  { id: 'field-bloom', name: { he: 'מכוורת פריחת השדה', en: 'Field Bloom Apiary' }, location: { he: 'אחו פרחים לדוגמה', en: 'Example flower meadow' }, type: { he: 'מהמכוורת', en: 'Apiary' }, description: { he: 'מכוורת בדיונית להדגמת דבש פרחי בר וצנצנות למזווה המשפחתי.', en: 'A fictional apiary illustrating wildflower honey and family pantry jars.' }, category: 'honey', fictional: true },
];
export const producers = [...demoProducers, ...businesses];
export const deliveryCities = [
  { id: 'jerusalem', region: 'jerusalem', he: 'ירושלים', en: 'Jerusalem' },
  { id: 'beit-shemesh', region: 'jerusalem', he: 'בית שמש', en: 'Beit Shemesh' },
  { id: 'modiin', region: 'center', he: 'מודיעין', en: 'Modiin' },
  { id: 'tel-aviv', region: 'center', he: 'תל אביב–יפו', en: 'Tel Aviv–Yafo' },
  { id: 'ramat-gan', region: 'center', he: 'רמת גן', en: 'Ramat Gan' },
  { id: 'rishon', region: 'center', he: 'ראשון לציון', en: 'Rishon LeZion' },
  { id: 'petah-tikva', region: 'center', he: 'פתח תקווה', en: 'Petah Tikva' },
  { id: 'netanya', region: 'sharon', he: 'נתניה', en: 'Netanya' },
  { id: 'haifa', region: 'north', he: 'חיפה', en: 'Haifa' },
  { id: 'beer-sheva', region: 'south', he: 'באר שבע', en: 'Beer Sheva' },
].map(city => ({ ...city, days: [0, 1, 2, 3, 4, 5] }));
