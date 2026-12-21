import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCart,addCartItem,updateCartItem,cartSummary,cartDeliveryDates } from '../cart-model.js';
import { storeConfig } from '../config.js';
const catalog=[{id:'honey',price:45,fulfillment:'standard'},{id:'cheese',price:32,fulfillment:'standard'},{id:'friday',price:229,fulfillment:'friday'}];
const empty=()=>normalizeCart({},catalog);
test('Products from different categories share one cart and sum their quantities',()=>{
  let cart=addCartItem(empty(),'honey',2,catalog);cart=addCartItem(cart,'cheese',1,catalog);
  const summary=cartSummary(cart,catalog);assert.equal(summary.lines.length,2);assert.equal(summary.count,3);assert.equal(summary.subtotal,122);
  cart=updateCartItem(cart,'honey',1,catalog);assert.equal(cartSummary(cart,catalog).subtotal,77);
  cart=updateCartItem(cart,'cheese',0,catalog);assert.equal(cartSummary(cart,catalog).subtotal,45);assert.equal(cart.items.length,1);
});
test('Adding the same product merges its quantity and rejects overflow',()=>{
  let cart=addCartItem(empty(),'honey',10,catalog);cart=addCartItem(cart,'honey',10,catalog);
  assert.equal(cart.items.length,1);assert.equal(cart.items[0].quantity,20);
  assert.throws(()=>addCartItem(cart,'honey',1,catalog),RangeError);
  for(const quantity of [0,-1,1.5,21,NaN,'2'])assert.throws(()=>addCartItem(empty(),'honey',quantity,catalog),RangeError);
  assert.throws(()=>addCartItem(empty(),'removed-product',1,catalog),/Unknown/);
});
test('Restored carts discard unavailable items and invalid quantities',()=>{
  const restored=normalizeCart({items:[{id:'honey',quantity:2},{id:'gone',quantity:1},{id:'cheese',quantity:-1},{id:'honey',quantity:1}],cityId:'jerusalem',deliveryDate:'2026-12-25'},catalog);
  assert.deepEqual(restored.items,[{id:'honey',quantity:3}]);assert.equal(restored.cityId,'jerusalem');assert.equal(restored.deliveryDate,'2026-12-25');
  assert.deepEqual(normalizeCart(null,catalog).items,[]);
});
test('Cart totals use current catalog prices, not prices stored by the browser',()=>{
  const cart={items:[{id:'honey',quantity:2,price:0}]};assert.equal(cartSummary(cart,catalog).subtotal,90);
  assert.equal(cartSummary(cart,[{...catalog[0],price:50}]).subtotal,100);
});
test('Totals calculate in cents and an unpriced item does not appear free',()=>{
  const prices=[{id:'a',price:.1},{id:'b',price:.2}];assert.equal(cartSummary({items:[{id:'a',quantity:1},{id:'b',quantity:1}]},prices).subtotal,.3);
  assert.equal(cartSummary({items:[{id:'a',quantity:1}]},[{id:'a',price:null}]).subtotal,null);
});
test('A mixed cart offers a common Friday date and follows the Wednesday cutoff',()=>{
  const cart={items:[{id:'honey',quantity:1},{id:'friday',quantity:1}],cityId:'jerusalem'};
  assert.equal(cartDeliveryDates(cart,new Date('2026-12-23T17:59:59Z'),storeConfig,catalog)[0].key,'2026-12-25');
  assert.equal(cartDeliveryDates(cart,new Date('2026-12-23T18:00:00Z'),storeConfig,catalog)[0].key,'2027-01-01');
  assert.ok(cartDeliveryDates(cart,new Date('2026-12-20T10:00:00Z'),storeConfig,catalog).every(item=>new Date(item.key+'T12:00:00Z').getUTCDay()===5));
});
test('Removing the Friday product restores ordinary weekday delivery choices',()=>{
  const cart={items:[{id:'honey',quantity:1}],cityId:'jerusalem'};
  const dates=cartDeliveryDates(cart,new Date('2026-12-20T10:00:00Z'),storeConfig,catalog);assert.equal(dates[0].key,'2026-12-22');assert.ok(dates.some(item=>new Date(item.key+'T12:00:00Z').getUTCDay()!==5));
  assert.deepEqual(cartDeliveryDates(empty(),new Date(),storeConfig,catalog),[]);
});
