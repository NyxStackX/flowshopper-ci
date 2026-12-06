import { afterEach, describe, expect, it, vi } from 'vitest';
import http from 'node:http';
import request from 'supertest';
import Stripe from 'stripe';
import WebSocket from 'ws';
import { createApp } from '../../../server/app.js';
import { createStore } from '../../../server/store.js';
import { createHub } from '../../../server/realtime.js';
import { checkEvent, createCollector } from '../../../server/events/collector.js';
import { AUTH, as } from './session.js';

function makeCatalog() {
  return [
    { id: 'FS-0001', name: 'Coral Bay Gourmet Baguette 1 piece', brand: 'Coral Bay Gourmet', category: 'Food', subcategory: 'Bakery', description: '', price_bells: 173, stock: 10, in_stock: true },
    { id: 'FS-0002', name: 'Island Harvest Frozen peas 1 kg', brand: 'Island Harvest', category: 'Food', subcategory: 'Frozen', description: '', price_bells: 250, stock: 2, in_stock: true },
  ];
}

const cart = { villager_id: 'V-0003', items: [{ product_id: 'FS-0001', quantity: 3 }, { product_id: 'FS-0002', quantity: 1 }] };

function setup(options = {}) {
  const catalog = makeCatalog();
  const reco = { sendEvents: vi.fn().mockResolvedValue({ delivered: true, result: { accepted: 1 } }), updateStock: vi.fn(), savePreferences: vi.fn().mockResolvedValue({ synced: true }) };
  const hub = { publish: vi.fn(), subscriberCount: () => 0 };
  const app = createApp({ catalog, reco, hub, auth: AUTH, ...options });
  return { app, catalog, reco, hub, services: app.locals.services };
}

describe('orders', () => {
  it('creates an order from the server prices, waiting for payment', async () => {
    const { app } = setup();
    const response = await (await as(app)).post('/api/orders').send({ ...cart, items: [{ product_id: 'FS-0001', quantity: 3, price_bells: 1 }] });
    expect(response.status).toBe(201);
    expect(response.body.order).toMatchObject({ status: 'pending_payment', total_bells: 519, villager_id: 'V-0003' });
    expect(response.body.provider).toBe('simulated');
    expect(response.body.checkout_url).toBe(`/pay/${response.body.order.id}`);
    expect((await (await as(app)).get(`/api/orders/${response.body.order.id}`)).body.status).toBe('pending_payment');
  });

  it('refuses an empty cart, a bad quantity, an unknown product or missing stock', async () => {
    const { app } = setup();
    const post = async (body) => (await as(app)).post('/api/orders').send({ villager_id: 'V-0003', ...body });
    expect((await post({ items: [] })).status).toBe(400);
    expect((await post({ items: [{ product_id: 'FS-0001', quantity: 0 }] })).status).toBe(400);
    expect((await post({ items: [{ product_id: 'FS-0001', quantity: 1.5 }] })).status).toBe(400);
    expect((await post({ items: [{ product_id: 'FS-9999', quantity: 1 }] })).body.error.code).toBe('unknown_product');
    expect((await post({ items: [{ product_id: 'FS-0002', quantity: 3 }] })).body.error.code).toBe('out_of_stock');
    expect((await request(app).post('/api/orders').send(cart)).status).toBe(401);
    expect((await (await as(app)).get('/api/orders/O-nothing')).status).toBe(404);
  });
});

describe('simulated payment', () => {
  it('confirms the order, takes the products out of stock and tells everyone', async () => {
    const { app, catalog, reco, hub } = setup();
    const { body } = await (await as(app)).post('/api/orders').send({ ...cart, personalization: true });
    const paid = await (await as(app)).post(`/api/payments/simulated/${body.order.id}`).send({ outcome: 'succeeded' });
    expect(paid.body).toMatchObject({ duplicate: false, type: 'checkout.session.completed' });

    const order = (await (await as(app)).get(`/api/orders/${body.order.id}`)).body;
    expect(order.status).toBe('paid');
    expect(catalog[0].stock).toBe(7);
    expect(catalog[1]).toMatchObject({ stock: 1, in_stock: true });
    expect(reco.updateStock).toHaveBeenCalledWith('FS-0001', 7);
    expect(reco.sendEvents).toHaveBeenCalledWith([expect.objectContaining({ type: 'order_confirmed', order_id: order.id, items: [{ product_id: 'FS-0001', quantity: 3 }, { product_id: 'FS-0002', quantity: 1 }] })]);
    expect(hub.publish).toHaveBeenCalledWith(`order:${order.id}`, 'order.updated', expect.objectContaining({ status: 'paid' }));
    expect(hub.publish).toHaveBeenCalledWith('stock', 'stock.updated', { product_id: 'FS-0002', stock: 1, in_stock: true });
  });

  it('keeps the order out of the recommendation history without consent', async () => {
    const { app, reco } = setup();
    const { body } = await (await as(app)).post('/api/orders').send(cart);
    await (await as(app)).post(`/api/payments/simulated/${body.order.id}`).send({ outcome: 'succeeded' });
    expect(reco.sendEvents).not.toHaveBeenCalled();
  });

  it('records a failed payment without touching the stock', async () => {
    const { app, catalog } = setup();
    const { body } = await (await as(app)).post('/api/orders').send(cart);
    await (await as(app)).post(`/api/payments/simulated/${body.order.id}`).send({ outcome: 'failed' });
    expect((await (await as(app)).get(`/api/orders/${body.order.id}`)).body).toMatchObject({ status: 'payment_failed', failure: 'payment_failed' });
    expect(catalog[0].stock).toBe(10);
  });

  it('processes each payment event only once', () => {
    const { services, catalog } = setup();
    const order = services.orders.create({ villagerId: 'V-0003', items: cart.items });
    const event = { id: 'evt_1', type: 'checkout.session.completed', data: { object: { metadata: { order_id: order.id }, payment_status: 'paid' } } };
    expect(services.payments.processEvent(event).duplicate).toBe(false);
    expect(services.payments.processEvent(event).duplicate).toBe(true);
    expect(catalog[0].stock).toBe(7);
  });
});

describe('Stripe in test mode', () => {
  const webhookSecret = 'whsec_test_secret';
  const stripe = new Stripe('sk_test_unit');

  function stripeSetup() {
    const create = vi.fn().mockResolvedValue({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' });
    const client = { checkout: { sessions: { create } }, webhooks: stripe.webhooks };
    return { ...setup({ stripe: { client, webhookSecret }, publicUrl: 'http://localhost:5173' }), create };
  }

  function signed(event) {
    const payload = JSON.stringify(event);
    return { payload, header: stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret }) };
  }

  it('opens a Stripe Checkout page with the order lines in euro cents', async () => {
    const { app, create } = stripeSetup();
    const response = await (await as(app)).post('/api/orders').send(cart);
    expect(response.body.checkout_url).toBe('https://checkout.stripe.com/c/pay/cs_test_1');
    const session = create.mock.calls[0][0];
    expect(session.metadata.order_id).toBe(response.body.order.id);
    expect(session.line_items[0]).toEqual({ quantity: 3, price_data: { currency: 'eur', unit_amount: 173, product_data: { name: 'Coral Bay Gourmet Baguette 1 piece' } } });
    expect(session.success_url).toBe(`http://localhost:5173/orders/${response.body.order.id}?checkout=success`);
    expect((await (await as(app)).post(`/api/payments/simulated/${response.body.order.id}`)).status).toBe(404);
  });

  it('accepts a signed webhook and confirms the order once', async () => {
    const { app } = stripeSetup();
    const { body } = await (await as(app)).post('/api/orders').send(cart);
    const event = { id: 'evt_test_1', type: 'checkout.session.completed', data: { object: { metadata: { order_id: body.order.id }, payment_status: 'paid' } } };
    const { payload, header } = signed(event);
    const send = async () => (await as(app)).post('/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', header).send(payload);
    expect((await send()).body).toMatchObject({ received: true, duplicate: false });
    expect((await send()).body).toMatchObject({ received: true, duplicate: true });
    expect((await (await as(app)).get(`/api/orders/${body.order.id}`)).body.status).toBe('paid');
  });

  it('refuses a webhook with a wrong signature', async () => {
    const { app } = stripeSetup();
    const { body } = await (await as(app)).post('/api/orders').send(cart);
    const event = { id: 'evt_test_2', type: 'checkout.session.completed', data: { object: { metadata: { order_id: body.order.id }, payment_status: 'paid' } } };
    const { payload } = signed(event);
    const forged = stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_wrong' });
    const response = await (await as(app)).post('/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', forged).send(payload);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_signature');
    expect((await (await as(app)).get(`/api/orders/${body.order.id}`)).body.status).toBe('pending_payment');
  });

  it('marks an expired checkout as failed, and refuses webhooks when Stripe is off', async () => {
    const { app } = stripeSetup();
    const { body } = await (await as(app)).post('/api/orders').send(cart);
    const { payload, header } = signed({ id: 'evt_test_3', type: 'checkout.session.expired', data: { object: { metadata: { order_id: body.order.id } } } });
    await (await as(app)).post('/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', header).send(payload);
    expect((await (await as(app)).get(`/api/orders/${body.order.id}`)).body).toMatchObject({ status: 'payment_failed', failure: 'expired' });
    expect((await request(setup().app).post('/webhooks/stripe').send('{}')).status).toBe(503);
  });

  it('reports a payment page that cannot be opened', async () => {
    const client = { checkout: { sessions: { create: vi.fn().mockRejectedValue(new Error('network')) } }, webhooks: stripe.webhooks };
    const { app } = setup({ stripe: { client, webhookSecret } });
    const response = await (await as(app)).post('/api/orders').send(cart);
    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('payment_unavailable');
  });
});

describe('event collection', () => {
  const byId = new Map(makeCatalog().map((product) => [product.id, product]));
  const event = (id, extra = {}) => ({ event_id: id, type: 'recommendation_shown', user_id: 'V-0003', product_id: 'FS-0001', feature: 'popular', timestamp: '2026-12-05T10:00:00Z', ...extra });

  it('checks every field of an event', () => {
    expect(checkEvent(event('a'), byId)).toBeNull();
    expect(checkEvent(event('a', { type: 'clicked_ad' }), byId)).toBe('unknown type clicked_ad');
    expect(checkEvent(event('a', { feature: undefined }), byId)).toBe('feature missing');
    expect(checkEvent(event('a', { timestamp: 'yesterday' }), byId)).toBe('timestamp is not ISO 8601');
    expect(checkEvent({ event_id: 'p', type: 'page_viewed', path: '/', timestamp: '2026-12-05T10:00:00Z' }, byId)).toBeNull();
  });

  it('ignores duplicates, keeps simulated events away from the models, and retries', async () => {
    const tasks = [];
    const reco = { sendEvents: vi.fn().mockResolvedValueOnce({ delivered: false, result: { error: 'down' } }).mockResolvedValue({ delivered: true, result: { accepted: 1, duplicates: 0 } }) };
    const collector = createCollector({ reco, store: createStore(), byId, retryDelays: [10], schedule: (task) => tasks.push(task) });

    expect(collector.receive([event('a'), event('a')]).accepted).toBe(1);
    expect(collector.receive([event('s')], { simulated: true }).accepted).toBe(1);
    await vi.waitFor(() => expect(tasks).toHaveLength(1));
    expect(collector.snapshot()).toMatchObject({ received: 3, duplicates: 1, retries: 1, pending: 1 });
    await tasks[0]();
    expect(collector.snapshot()).toMatchObject({ forwarded: 1, pending: 0 });
    expect(reco.sendEvents).toHaveBeenCalledTimes(2);
    expect(reco.sendEvents.mock.calls.flat(2).map((sent) => sent.event_id)).toEqual(['a', 'a']);
  });

  it('drops a batch after the last retry', async () => {
    const reco = { sendEvents: vi.fn().mockResolvedValue({ delivered: false, result: { error: 'down' } }) };
    const collector = createCollector({ reco, store: createStore(), byId, retryDelays: [], schedule: vi.fn() });
    collector.receive([event('a')]);
    await vi.waitFor(() => expect(collector.snapshot().dropped).toBe(1));
  });
});

describe('back-office summary', () => {
  it('counts sales, villagers, the data flow and suggestions, with or without simulated traffic', async () => {
    const { app } = setup();
    const real = await (await as(app)).post('/api/orders').send(cart);
    await (await as(app)).post(`/api/payments/simulated/${real.body.order.id}`).send({ outcome: 'succeeded' });
    const fake = await (await as(app, 'staff')).post('/api/orders').send({ ...cart, items: [{ product_id: 'FS-0001', quantity: 1 }], simulated: true });
    await (await as(app, 'staff')).post(`/api/payments/simulated/${fake.body.order.id}`).send({ outcome: 'succeeded' });
    await (await as(app)).post('/api/events').send({ events: [
      { event_id: 'x1', type: 'recommendation_shown', user_id: 'V-0003', product_id: 'FS-0001', feature: 'usual', timestamp: '2026-12-05T10:00:00Z' },
      { event_id: 'x2', type: 'recommendation_clicked', user_id: 'V-0003', product_id: 'FS-0001', feature: 'usual', timestamp: '2026-12-05T10:00:01Z' },
    ] });
    await (await as(app)).put('/api/villagers/V-0003/preferences').send({ allergens: ['milk'] });

    const all = (await (await as(app, 'staff')).get('/api/backoffice/summary')).body;
    expect(all.sales).toMatchObject({ paid_orders: 2, revenue_bells: 769 + 173 });
    expect(all.sales.top_products[0]).toEqual({ name: 'Coral Bay Gourmet Baguette 1 piece', quantity: 4 });
    expect(all.recommendations.by_feature).toEqual([{ feature: 'usual', shown: 1, clicked: 1, dismissed: 0, added: 0, click_rate: 100 }]);
    expect(all.data_flow.payment_provider).toBe('simulated');

    const real_only = (await (await as(app, 'staff')).get('/api/backoffice/summary?simulated=exclude')).body;
    expect(real_only.sales).toMatchObject({ paid_orders: 1, revenue_bells: 769 });
  });
});

describe('live updates', () => {
  let server;
  afterEach(() => server?.close());

  it('sends order updates to the browsers subscribed to that order only', async () => {
    const hub = createHub();
    server = http.createServer();
    hub.attach(server);
    await new Promise((resolve) => server.listen(0, resolve));
    const socket = new WebSocket(`ws://localhost:${server.address().port}/ws`);
    const messages = [];
    socket.on('message', (raw) => messages.push(JSON.parse(raw)));
    await new Promise((resolve) => socket.on('open', resolve));
    socket.send(JSON.stringify({ type: 'subscribe', channels: ['order:O-abc', 'secrets'] }));
    await vi.waitFor(() => expect(messages[0]).toMatchObject({ type: 'subscribed', data: { channels: ['order:O-abc'] } }));

    hub.publish('order:O-other', 'order.updated', { id: 'O-other' });
    hub.publish('order:O-abc', 'order.updated', { id: 'O-abc', status: 'paid' });
    await vi.waitFor(() => expect(messages).toHaveLength(2));
    expect(messages[1]).toMatchObject({ channel: 'order:O-abc', type: 'order.updated', data: { status: 'paid' } });
    socket.close();
    hub.close();
  });
});
