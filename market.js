// Public directory references. These businesses are research examples, not confirmed SHORESH partners.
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
export const producers = [
  { id: 'havivian', name: { he: 'משק חביביאן', en: 'Havivian Farm' }, location: { he: 'נחם', en: 'Naham' }, type: { he: 'מהשדה', en: 'Seasonal produce' }, description: { he: 'משק משפחתי המגדל ירקות עונתיים ומפעיל שוק מקומי לצד השדות.', en: 'A family farm growing seasonal vegetables, with a local market beside the fields.' }, source: 'https://tour-yehuda.org.il/business/628/' },
  { id: 'iza', name: { he: 'עיזה פזיזה', en: 'Iza Pziza Dairy' }, location: { he: 'טל שחר', en: 'Tal Shahar' }, type: { he: 'מהמחלבה', en: 'Goat dairy' }, description: { he: 'מחלבת בוטיק משפחתית עם גבינות עיזים טריות ובשלות, מעדנייה ומרכז מבקרים.', en: 'A family boutique dairy making fresh and matured goat cheeses, with a deli and visitor centre.' }, source: 'https://tour-yehuda.org.il/business/681/' },
  { id: 'ishlechem', name: { he: 'אישלחם', en: 'Ishlechem Bakery' }, location: { he: 'תעוז', en: 'Taoz' }, type: { he: 'מהמאפייה', en: 'Sourdough bakery' }, description: { he: 'מאפיית בוטיק המתמחה בלחמי מחמצת, ובהם כוסמין, שיפון ולחמים כפריים.', en: 'A boutique bakery specialising in sourdough, including spelt, rye and rustic loaves.' }, source: 'https://tour-yehuda.org.il/business/990/' },
  { id: 'mashroom', name: { he: 'מאשרום', en: 'Mashroom Farm' }, location: { he: 'צפרירים', en: 'Tzafririm' }, type: { he: 'פטריות גורמה', en: 'Gourmet mushrooms' }, description: { he: 'חווה לגידול פטריות גורמה למאכל, עם מארזים טריים וערכות לגידול ביתי.', en: 'A gourmet mushroom farm offering fresh mushroom packs and home-growing kits.' }, source: 'https://tour-yehuda.org.il/business/מאשרום-חווה-לגידול-פטריות-גורמה-ומרפא/' },
  { id: 'bodida', name: { he: 'בודידה', en: 'Bodida Olive Press' }, location: { he: 'לוזית', en: 'Luzit' }, type: { he: 'מבית הבד', en: 'Olive press' }, description: { he: 'בית בד בעמק האלה המייצר שמן מזיתים הגדלים באדמות לוזית, ובהם זן נאבאלי.', en: 'An Elah Valley olive press making oil from olives grown around Luzit, including Nabali olives.' }, source: 'https://tour-yehuda.org.il/business/736/' },
  { id: 'agur', name: { he: 'יקב עגור', en: 'Agur Winery' }, location: { he: 'עגור', en: 'Agur' }, type: { he: 'מהכרם', en: 'Judean wine' }, description: { he: 'יקב מקומי המייצר יינות מכרמים בהרי ובעמקי יהודה, עם דגש על הביטוי של המקום.', en: 'A local winery making wines from the hills and valleys of Judea, with an emphasis on the character of the region.' }, source: 'https://tour-yehuda.org.il/business/103/' },
  { id: 'ikar', name: { he: 'איכר הארץ', en: 'Ikar Haaretz Deli' }, location: { he: 'בית נקופה', en: 'Beit Nekofa' }, type: { he: 'מהמעדנייה', en: 'Regional deli' }, description: { he: 'מעדניית בוטיק עם ירקות, פירות, גבינות, מאפים ומבחר טעמים אזוריים.', en: 'A boutique deli with vegetables, fruit, cheeses, baked goods and regional flavours.' }, source: 'https://tour-yehuda.org.il/business/1030/' },
];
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
