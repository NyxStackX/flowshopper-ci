const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { FlowshopperStore, parseCsvLine } = require('../../server/store');
const { handleStripeWebhook } = require('../../server/webhooks/stripe');

function makeStore() {
  const runtimeFile = path.join(os.tmpdir(), `flowshopper-test-${process.pid}-${Date.now()}-${Math.random()}.json`);
  const store = new FlowshopperStore({ runtimeFile });
  return { store, runtimeFile };
}

test('CSV parser preserves commas inside quoted fields', () => {
  assert.deepEqual(parseCsvLine('one,"two, with comma",three'), ['one', 'two, with comma', 'three']);
});

test('catalog filtering hides declared allergens', () => {
  const { store, runtimeFile } = makeStore();
  store.updatePreferences('V-0003', { declaredAllergens: ['gluten'] });
  const products = store.products({ userId: 'V-0003', limit: 500 });
  assert.ok(products.length > 0);
  assert.ok(products.every((product) => !product.allergens.includes('gluten')));
  fs.rmSync(runtimeFile, { force: true });
});

test('payment confirmation decrements stock and is idempotent', () => {
  const { store, runtimeFile } = makeStore();
  const product = store.product('FS-0001');
  const initialStock = product.stock;
  store.addToCart('V-0003', product.id, 1);
  const order = store.createPendingOrder('V-0003');
  const event = { id: 'evt_unit_1', type: 'payment_intent.succeeded', data: { object: { id: order.paymentIntentId, metadata: { order_id: order.id } } } };
  const result = handleStripeWebhook({ rawBody: JSON.stringify(event), signature: '', secret: '', store });
  assert.equal(result.order.status, 'paid');
  assert.equal(store.product(product.id).stock, initialStock - 1);
  const duplicate = handleStripeWebhook({ rawBody: JSON.stringify(event), signature: '', secret: '', store });
  assert.equal(duplicate.duplicate, true);
  assert.equal(store.product(product.id).stock, initialStock - 1);
  fs.rmSync(runtimeFile, { force: true });
});
