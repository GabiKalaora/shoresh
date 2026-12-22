import { cartSummary, cartDeliveryDates } from './cart-model.js';

export function exampleOrder(cart, catalog, config, now = new Date()) {
  if (!config.presentationMode) throw new Error('Presentation checkout is disabled');
  const summary = cartSummary(cart, catalog);
  if (!summary.lines.length || !Number.isFinite(summary.subtotal)) throw new Error('Choose priced demo products');
  const city = config.deliveryCities.find(item => item.id === cart.cityId);
  const delivery = cartDeliveryDates(cart, now, config, catalog).find(item => item.key === cart.deliveryDate);
  if (!city || !delivery) throw new Error('Choose a demo city and delivery date');
  const fee = config.presentationDeliveryFee;
  if (!Number.isFinite(fee) || fee < 0) throw new Error('Invalid demo delivery fee');
  return { ...summary, city, delivery, deliveryFee: fee, total: (Math.round(summary.subtotal * 100) + Math.round(fee * 100)) / 100 };
}
