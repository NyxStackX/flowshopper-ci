import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { AUTH, as } from './session.js';
import { createApp, searchProducts } from '../../../server/app.js';

const catalog = [
  { id: 'FS-0001', name: 'Coral Bay Gourmet Baguette 1 piece', brand: 'Coral Bay Gourmet', category: 'Food', subcategory: 'Bakery', description: 'Golden crust', in_stock: true },
  { id: 'FS-0002', name: 'Island Harvest Frozen peas 1 kg', brand: 'Island Harvest', category: 'Food', subcategory: 'Frozen', description: 'Sweet peas', in_stock: true },
  { id: 'FS-0003', name: 'Sparkle Cove Dish soap', brand: 'Sparkle Cove', category: 'Household', subcategory: 'Cleaning', description: 'For a golden shine', in_stock: false },
];
const app = createApp({ catalog, auth: AUTH });

describe('store API', () => {
  it('answers on /api/health with the number of products', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', products: 3 });
  });

  it('lists every product', async () => {
    const response = await request(app).get('/api/products');
    expect(response.body.count).toBe(3);
  });

  it('filters by category and aisle', async () => {
    const food = await request(app).get('/api/products?category=Food');
    expect(food.body.count).toBe(2);
    const frozen = await request(app).get('/api/products?subcategory=Frozen');
    expect(frozen.body.items.map((p) => p.id)).toEqual(['FS-0002']);
  });

  it('searches, with matches in the name first', async () => {
    const response = await request(app).get('/api/products?q=golden');
    expect(response.body.items.map((p) => p.id)).toEqual(['FS-0001', 'FS-0003']);
  });

  it('lists the aisles with their number of products', async () => {
    const response = await request(app).get('/api/aisles');
    expect(response.body.items).toEqual([
      { name: 'Bakery', count: 1 }, { name: 'Frozen', count: 1 }, { name: 'Cleaning', count: 1 },
    ]);
  });

  it('returns one product by id', async () => {
    const response = await request(app).get('/api/products/FS-0003');
    expect(response.body.name).toBe('Sparkle Cove Dish soap');
  });

  it('gives an explicit error for an unknown product', async () => {
    const response = await request(app).get('/api/products/FS-9999');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('unknown_product');
  });

  it('gives an explicit error for an unknown API route', async () => {
    const response = await request(app).get('/api/nothing');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('unknown_route');
  });
});

describe('searchProducts', () => {
  it('needs every word and ignores accents and case', () => {
    expect(searchProducts(catalog, 'FROZEN PEAS').map((p) => p.id)).toEqual(['FS-0002']);
    expect(searchProducts(catalog, 'baguétte').map((p) => p.id)).toEqual(['FS-0001']);
    expect(searchProducts(catalog, 'peas soap')).toEqual([]);
    expect(searchProducts(catalog, '   ')).toEqual([]);
  });
});

describe('recommendations', () => {
  it('adds the catalog fields to each suggestion and drops unknown products', async () => {
    const reco = {
      recommendations: vi.fn().mockResolvedValue({
        available: true,
        items: [
          { product_id: 'FS-0002', reason: 'In 4 of your last 10 orders', in_stock: true },
          { product_id: 'FS-9999', reason: 'Not in this catalog' },
        ],
      }),
    };
    const response = await (await as(createApp({ catalog, reco, auth: AUTH }))).get('/api/recommendations/usual?user_id=V-0003&k=5');
    expect(reco.recommendations).toHaveBeenCalledWith('usual', { user_id: 'V-0003', k: '5', product_id: undefined });
    expect(response.body.available).toBe(true);
    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0]).toMatchObject({ id: 'FS-0002', subcategory: 'Frozen', reason: 'In 4 of your last 10 orders' });
  });

  it('answers without suggestions when the recommendation system is down', async () => {
    const reco = { recommendations: vi.fn().mockResolvedValue({ available: false, items: [], message: 'down' }) };
    const response = await (await as(createApp({ catalog, reco, auth: AUTH }))).get('/api/recommendations/popular');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ available: false, items: [] });
  });

  it('answers without suggestions when no recommendation system is configured', async () => {
    const response = await request(app).get('/api/recommendations/popular');
    expect(response.body).toMatchObject({ available: false, items: [] });
  });

  it('rejects an unknown feature', async () => {
    const response = await request(app).get('/api/recommendations/everything');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('unknown_feature');
  });
});

describe('events', () => {
  it('answers at once and forwards the batch', async () => {
    const reco = { sendEvents: vi.fn().mockResolvedValue({ delivered: true }) };
    const events = [
      { event_id: 'e1', type: 'recommendation_dismissed', user_id: 'V-0003', product_id: 'FS-0001', feature: 'usual', timestamp: '2026-12-05T10:00:00Z' },
      { event_id: 'e2', type: 'recommendation_shown', user_id: 'V-0003', product_id: 'FS-9999', feature: 'usual', timestamp: '2026-12-05T10:00:00Z' },
    ];
    const response = await (await as(createApp({ catalog, reco, auth: AUTH }))).post('/api/events').send({ events });
    expect(response.status).toBe(202);
    expect(response.body).toEqual({ received: 2, accepted: 1, rejected: [{ index: 1, event_id: 'e2', reason: 'unknown product_id FS-9999' }] });
    expect(reco.sendEvents).toHaveBeenCalledWith([events[0]]);
  });

  it('rejects a body without an events array', async () => {
    const response = await request(app).post('/api/events').send({ event: {} });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_parameter');
  });
});

describe('villager preferences and erasure', () => {
  const body = { diets: ['vegan'], allergens: ['milk', 'milk'], favorite_categories: ['Bakery'] };

  it('sends the declared preferences to the recommendation system', async () => {
    const reco = { savePreferences: vi.fn().mockResolvedValue({ synced: true }) };
    const response = await (await as(createApp({ catalog, reco, auth: AUTH }))).put('/api/villagers/V-0003/preferences').send(body);
    expect(response.body).toEqual({ saved: true, synced: true });
    expect(reco.savePreferences).toHaveBeenCalledWith('V-0003', { diets: ['vegan'], allergens: ['milk'], favorite_categories: ['Bakery'] });
  });

  it('refuses values outside the contract', async () => {
    const reco = { savePreferences: vi.fn() };
    const server = createApp({ catalog, reco, auth: AUTH });
    const allergen = await (await as(server)).put('/api/villagers/V-0003/preferences').send({ allergens: ['chocolate'] });
    expect(allergen.status).toBe(400);
    expect(allergen.body.error.message).toContain('chocolate');
    const aisle = await (await as(server)).put('/api/villagers/V-0003/preferences').send({ favorite_categories: ['Garden'] });
    expect(aisle.status).toBe(400);
    const id = await (await as(server)).put('/api/villagers/admin/preferences').send(body);
    expect(id.status).toBe(400);
    expect(reco.savePreferences).not.toHaveBeenCalled();
  });

  it('still saves when the recommendation system is down', async () => {
    const reco = { savePreferences: vi.fn().mockResolvedValue({ synced: false, message: 'down' }) };
    const response = await (await as(createApp({ catalog, reco, auth: AUTH }))).put('/api/villagers/V-0003/preferences').send(body);
    expect(response.body).toEqual({ saved: true, synced: false, message: 'down' });
  });

  it('erases the villager in the recommendation system', async () => {
    const reco = { eraseVillager: vi.fn().mockResolvedValue({ erased: true, eventsErased: 12 }) };
    const response = await (await as(createApp({ catalog, reco, auth: AUTH }))).delete('/api/villagers/V-0003');
    expect(response.body).toEqual({ user_id: 'V-0003', erased: true, events_erased: 12 });
  });

  it('answers 503 when the erasure could not be done', async () => {
    const reco = { eraseVillager: vi.fn().mockResolvedValue({ erased: false, message: 'HTTP 500' }) };
    const response = await (await as(createApp({ catalog, reco, auth: AUTH }))).delete('/api/villagers/V-0003');
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('reco_unavailable');
    expect((await (await as(app)).delete('/api/villagers/V-0003')).status).toBe(503);
  });
});
