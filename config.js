import { deliveryCities } from './market.js';
// Public storefront settings. Never put API keys, passwords, or customer data here.
export const storeConfig = {
  brand: 'shoresh',
  brandHebrew: 'שורש',
  publicOrigin: 'https://shoresh-israel.pages.dev',
  defaultLanguage: 'he',
  sampleMode: true, // Packages and prices are illustrative until you confirm them.
  presentationMode: true,
  presentationDeliveryFee: 18,
  timeZone: 'Asia/Jerusalem',
  orderCutoffHour: 20, // Wednesday at 20:00, Jerusalem time.
  deliveryWindow: { en: 'Sunday–Friday', he: 'ראשון–שישי' },
  deliveryCities, // Illustrative city routes for the farm-owner presentation.
  deliveryLeadDays: 2, // Preparation days, excluding Saturday.
  deliveryHorizonDays: 21,
  deliveryPausedDates: [], // YYYY-MM-DD dates in Israel time; add holidays or paused routes here.
  // The payment provider must collect name, telephone, and full delivery address.
  // Set this to true only after configuring and verifying those checkout fields.
  checkoutCollectsDeliveryDetails: false,
  // Product prices, copy, and public payment links are managed in the owner studio.
  // The storefront fills this from the generated published catalog at runtime.
  products: {},
  // Optional public business contacts. WhatsApp needs international digits only.
  whatsappNumber: '',
  contactEmail: 'shoreshconnections@gmail.com',
  contactDelivery: 'direct',
  contactPhone: '+972 53-829-8810',
  // Illustrative regions for the planned nationwide service.
  // Confirm actual cities, routes, and delivery fees before enabling orders.
  deliveryAreas: [
    { id: 'jerusalem', en: 'Jerusalem & the Judean Hills', he: 'ירושלים והרי יהודה' },
    { id: 'center', en: 'Tel Aviv & Central Israel', he: 'תל אביב והמרכז' },
    { id: 'sharon', en: 'The Sharon & Coastal Plain', he: 'השרון ומישור החוף' },
    { id: 'north', en: 'Haifa & Northern Israel', he: 'חיפה והצפון' },
    { id: 'south', en: 'Be’er Sheva & Southern Israel', he: 'באר שבע והדרום' },
  ],
};
