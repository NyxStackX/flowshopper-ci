// Store API. Kept apart from index.js so tests can start it without a port.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { FEATURES } from './reco.js';
import { createStore } from './store.js';
import { createOrders, OrderError } from './orders.js';
import { createPayments } from './payments.js';
import { stripeWebhookRouter } from './webhooks/stripe.js';
import { createCollector } from './events/collector.js';
import { summarize } from './backoffice.js';

// Values accepted by the recommendation system (CONTRACT.md, section 6).
export const DIETS = ['vegetarian', 'vegan', 'gluten_free'];
export const ALLERGENS = ['celery', 'crustaceans', 'eggs', 'fish', 'gluten', 'milk', 'molluscs',
  'mustard', 'nuts', 'peanuts', 'sesame', 'soy', 'sulphites'];
const VILLAGER_ID = /^V-\d{4,}$/;

// Returns the cleaned preferences, or a message saying what is wrong.
export function checkPreferences(body, aisles) {
  const lists = { diets: DIETS, allergens: ALLERGENS, favorite_categories: aisles };
  const preferences = {};
  for (const [field, allowed] of Object.entries(lists)) {
    const values = body?.[field] ?? [];
    if (!Array.isArray(values)) return { error: `${field}: an array is required.` };
    const unknown = values.filter((value) => !allowed.includes(value));
    if (unknown.length) return { error: `${field}: unknown value ${unknown.join(', ')}.` };
    preferences[field] = [...new Set(values)];
  }
  return { preferences };
}

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

function normalize(text) {
  return String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Simple search: every word of the query must appear in the name, brand, aisle or description.
// Matches in the name rank first.
export function searchProducts(catalog, query) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return catalog
    .map((product) => {
      const name = normalize(`${product.name} ${product.brand}`);
      const rest = normalize(`${product.subcategory} ${product.description || ''}`);
      if (!words.every((word) => name.includes(word) || rest.includes(word))) return null;
      const score = words.filter((word) => name.includes(word)).length;
      return { product, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
    .map(({ product }) => product);
}

export function createApp({ catalog, clientDist, reco, store = createStore(), hub = null, stripe = {}, publicUrl = '' }) {
  const app = express();
  const byId = new Map(catalog.map((product) => [product.id, product]));
  const aisles = [...new Set(catalog.map((product) => product.subcategory))];

  // Stock sold since the catalog file was written.
  for (const [id, stock] of Object.entries(store.data.stock)) {
    const product = byId.get(id);
    if (product) Object.assign(product, { stock, in_stock: stock > 0 });
  }

  const orders = createOrders({ byId, store, hub, reco });
  const payments = createPayments({ secretKey: stripe.secretKey, webhookSecret: stripe.webhookSecret, stripe: stripe.client, orders, store });
  const collector = createCollector({ reco, store, hub, byId });
  app.locals.services = { orders, payments, collector, store, hub };

  // The Stripe webhook needs the raw body to check its signature: it comes before express.json().
  app.use(stripeWebhookRouter(payments));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', products: catalog.length });
  });

  // GET /api/products?category=Food&subcategory=Bakery&q=bread
  app.get('/api/products', (req, res) => {
    const { category, subcategory, q } = req.query;
    let items = q ? searchProducts(catalog, q) : catalog;
    items = items.filter((product) =>
      (!category || product.category === category) &&
      (!subcategory || product.subcategory === subcategory));
    res.json({ count: items.length, items });
  });

  // GET /api/aisles: each aisle with its number of products, in catalog order.
  app.get('/api/aisles', (_req, res) => {
    const counts = new Map();
    for (const product of catalog) counts.set(product.subcategory, (counts.get(product.subcategory) || 0) + 1);
    res.json({ items: [...counts].map(([name, count]) => ({ name, count })) });
  });

  app.get('/api/products/:id', (req, res) => {
    const product = byId.get(req.params.id);
    if (!product) return sendError(res, 404, 'unknown_product', `No product with id ${req.params.id}.`);
    res.json(product);
  });

  // Suggestions, with the catalog fields the store displays. When the recommendation
  // API is slow or down, the answer is { available: false, items: [] } and the store
  // simply shows no suggestions.
  app.get('/api/recommendations/:feature', async (req, res) => {
    const { feature } = req.params;
    if (!FEATURES.includes(feature)) {
      return sendError(res, 404, 'unknown_feature', `Feature must be one of ${FEATURES.join(', ')}.`);
    }
    if (!reco) return res.json({ feature, available: false, items: [], message: 'recommendations not configured' });
    const { user_id, k, product_id } = req.query;
    const answer = await reco.recommendations(feature, { user_id, k, product_id });
    const items = answer.items
      .filter((item) => byId.has(item.product_id))
      .map((item) => ({ ...byId.get(item.product_id), reason: item.reason, in_stock: item.in_stock ?? byId.get(item.product_id).in_stock }));
    res.json({ feature, available: answer.available, items, message: answer.message });
  });

  // Events (CONTRACT.md, section 4, and docs/INSTRUMENTATION.md). The store answers at once;
  // forwarding to the recommendation system happens in the background, with retries.
  app.post('/api/events', (req, res) => {
    const events = Array.isArray(req.body?.events) ? req.body.events : null;
    if (!events) return sendError(res, 400, 'invalid_parameter', 'events: an array is required.');
    if (events.length > 200) return sendError(res, 400, 'invalid_parameter', 'events: at most 200 per batch.');
    const result = collector.receive(events, { simulated: req.body.simulated === true });
    res.status(202).json({ received: events.length, ...result });
  });

  // Orders and payment (docs/PAYMENT.md).
  app.get('/api/payments/config', (_req, res) => res.json({ provider: payments.provider }));

  app.post('/api/orders', async (req, res) => {
    let order;
    try {
      order = orders.create({
        villagerId: req.body?.villager_id, items: req.body?.items,
        personalization: req.body?.personalization === true, simulated: req.body?.simulated === true,
      });
    } catch (error) {
      if (error instanceof OrderError) return sendError(res, error.status, error.code, error.message);
      throw error;
    }
    try {
      const baseUrl = publicUrl || req.get('origin') || `${req.protocol}://${req.get('host')}`;
      const checkout = await payments.startCheckout(order, baseUrl);
      res.status(201).json({ order, checkout_url: checkout.url, provider: checkout.provider });
    } catch (error) {
      orders.markFailed(order.id, 'checkout_unavailable');
      sendError(res, 502, 'payment_unavailable', `La page de paiement n'a pas pu s'ouvrir : ${error.message}`);
    }
  });

  app.get('/api/orders/:id', (req, res) => {
    const order = orders.get(req.params.id);
    if (!order) return sendError(res, 404, 'unknown_order', `No order with id ${req.params.id}.`);
    res.json(order);
  });

  // The test payment page reports the outcome here: for every order when Stripe is not
  // configured, and for the simulator's orders only when it is.
  app.post('/api/payments/simulated/:id', (req, res) => {
    const order = orders.get(req.params.id);
    if (!order) return sendError(res, 404, 'unknown_order', `No order with id ${req.params.id}.`);
    if (payments.provider !== 'simulated' && !order.simulated) return sendError(res, 404, 'unknown_route', 'Payments go through Stripe.');
    const outcome = req.body?.outcome === 'failed' ? 'failed' : 'succeeded';
    res.json(payments.simulate(req.params.id, outcome));
  });

  // Back-office figures. ?simulated=exclude leaves the simulator's traffic out.
  app.get('/api/backoffice/summary', (req, res) => {
    res.json(summarize({
      store, catalog, collector, hub, provider: payments.provider, includeSimulated: req.query.simulated !== 'exclude',
    }));
  });

  // Declared preferences. The villager's own copy is kept by the store; this sends it to
  // the recommendation system so that suggestions respect it. synced: false means it
  // could not be reached: the store keeps working and the villager can save again later.
  app.put('/api/villagers/:id/preferences', async (req, res) => {
    if (!VILLAGER_ID.test(req.params.id)) return sendError(res, 400, 'invalid_parameter', 'Unknown villager id format.');
    const { preferences, error } = checkPreferences(req.body, aisles);
    if (error) return sendError(res, 400, 'invalid_parameter', error);
    if (!reco) return res.json({ saved: true, synced: false, message: 'recommendations not configured' });
    store.data.preferences[req.params.id] = preferences;
    store.save();
    hub?.publish('backoffice', 'villagers.updated', {});
    const answer = await reco.savePreferences(req.params.id, preferences);
    res.json({ saved: true, ...answer });
  });

  // "My data": erase what the recommendation system keeps. If it cannot be reached,
  // the answer is 503 and the store erases nothing, so the villager can simply retry.
  app.delete('/api/villagers/:id', async (req, res) => {
    if (!VILLAGER_ID.test(req.params.id)) return sendError(res, 400, 'invalid_parameter', 'Unknown villager id format.');
    if (!reco) return sendError(res, 503, 'reco_unavailable', 'The recommendation system is not configured.');
    const answer = await reco.eraseVillager(req.params.id);
    if (!answer.erased) return sendError(res, 503, 'reco_unavailable', answer.message);
    // The store's own copy goes too. Paid orders stay: they are the shop's accounting records.
    delete store.data.preferences[req.params.id];
    store.data.events = store.data.events.filter((event) => event.user_id !== req.params.id);
    store.data.erasures += 1;
    store.save();
    hub?.publish('backoffice', 'villagers.updated', {});
    res.json({ user_id: req.params.id, erased: true, events_erased: answer.eventsErased });
  });

  app.use('/api', (_req, res) => sendError(res, 404, 'unknown_route', 'This API route does not exist.'));

  // In production, the built React app is served by the same server.
  if (clientDist && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/(api|ws|webhooks)\/).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  return app;
}
