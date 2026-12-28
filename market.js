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
  { id: 'brook-field', name: { he: 'משק נחל ושדה', en: 'Brook & Field Farm' }, location: { he: 'אזור גבעות', en: 'Hill region' }, type: { he: 'מהשדה', en: 'Seasonal produce' }, description: { he: 'משק משפחתי עם מבחר ירקות, פירות ומארזי עונה למטבח הביתי.', en: 'A family farm with vegetables, fruit and seasonal boxes for the home kitchen.' }, category: 'produce', fictional: true },
  { id: 'valley-dairy', name: { he: 'מחלבת נוף העמק', en: 'Valley View Dairy' }, location: { he: 'אזור עמק', en: 'Valley region' }, type: { he: 'מהמחלבה', en: 'Goat dairy' }, description: { he: 'מחלבה עם גבינות עיזים טריות, גבינות בשלות ומבחרים לשולחן משותף.', en: 'A dairy with fresh goat cheeses, matured cheeses and selections for sharing.' }, category: 'cheese', fictional: true },
  { id: 'stone-grain', name: { he: 'מאפיית אבן ושיבולת', en: 'Stone & Grain Bakery' }, location: { he: 'כפר', en: 'Village' }, type: { he: 'מהמאפייה', en: 'Sourdough bakery' }, description: { he: 'מאפייה של כיכרות מחמצת כפריות ולחמי כוסמין, לפרוסה של בוקר ולשולחן הביתי.', en: 'A bakery with rustic sourdough and spelt loaves for morning slices and the family table.' }, category: 'bread', fictional: true },
  { id: 'forest-shade', name: { he: 'פטריות צל היער', en: 'Forest Shade Mushrooms' }, location: { he: 'שולי יער', en: 'Woodland edge' }, type: { he: 'פטריות גורמה', en: 'Gourmet mushrooms' }, description: { he: 'חוות פטריות עם מארזים למטבח הביתי, מהמחבת ועד לתבשיל.', en: 'A mushroom farm with packs for home cooking, from the skillet to a comforting stew.' }, category: 'produce', fictional: true },
  { id: 'green-branch', name: { he: 'בית בד ענף ירוק', en: 'Green Branch Olive Press' }, location: { he: 'גבעות זיתים', en: 'Olive hills' }, type: { he: 'מבית הבד', en: 'Olive press' }, description: { he: 'בית בד עם שמני זית מזנים שונים, לזילוף על השולחן ולבישולי הבית.', en: 'An olive press with varietal oils for the table and everyday home cooking.' }, category: 'oliveOil', fictional: true },
  { id: 'vineyard-trail', name: { he: 'יקב שביל הכרם', en: 'Vineyard Trail Winery' }, location: { he: 'שביל כרמים', en: 'Vineyard trail' }, type: { he: 'מהכרם', en: 'Winery' }, description: { he: 'יקב עם יינות אדומים, לבנים ורוזה לארוחה, לאירוח ולשיחה סביב השולחן.', en: 'A winery with red, white and rosé wines for meals, gatherings and conversation around the table.' }, category: 'wine', fictional: true },
  { id: 'village-table', name: { he: 'מעדניית שולחן הכפר', en: 'Village Table Deli' }, location: { he: 'מרכז כפר', en: 'Village centre' }, type: { he: 'מהמעדנייה', en: 'Deli' }, description: { he: 'מעדנייה עם מארזי אירוח וצנצנות ירקות כבושים, לטעמים קטנים שכיף לחלוק.', en: 'A deli with sharing boxes and jars of pickled vegetables for small bites around the table.' }, category: 'boxes', fictional: true },
  { id: 'field-bloom', name: { he: 'מכוורת פריחת השדה', en: 'Field Bloom Apiary' }, location: { he: 'אחו פרחים', en: 'Flower meadow' }, type: { he: 'מהמכוורת', en: 'Apiary' }, description: { he: 'מכוורת עם דבש פרחי בר וצנצנות למזווה המשפחתי, למתיקות ביומיום.', en: 'An apiary with wildflower honey and family pantry jars for everyday sweetness.' }, category: 'honey', fictional: true },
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
