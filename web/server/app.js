// Store API. Kept apart from index.js so tests can start it without a port.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { FEATURES } from './reco.js';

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

export function createApp({ catalog, clientDist, reco }) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));
  const byId = new Map(catalog.map((product) => [product.id, product]));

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

  // Events for the recommendation system (CONTRACT.md, section 4). The store answers
  // at once and forwards in the background, so browsing never waits for it.
  app.post('/api/events', (req, res) => {
    const events = Array.isArray(req.body?.events) ? req.body.events : null;
    if (!events) return sendError(res, 400, 'invalid_parameter', 'events: an array is required.');
    res.status(202).json({ received: events.length });
    if (reco && events.length) reco.sendEvents(events);
  });

  app.use('/api', (_req, res) => sendError(res, 404, 'unknown_route', 'This API route does not exist.'));

  // In production, the built React app is served by the same server.
  if (clientDist && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  return app;
}
