import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../server/app.js';
import { createAuth, readCookies } from '../../../server/auth.js';
import { createStore } from '../../../server/store.js';
import { AUTH, as } from './session.js';

const catalog = [
  { id: 'FS-0001', name: 'Coral Bay Gourmet Baguette 1 piece', brand: 'Coral Bay Gourmet', category: 'Food', subcategory: 'Bakery', description: '', price_bells: 173, stock: 10, in_stock: true },
];

function makeApp() {
  const reco = {
    recommendations: vi.fn().mockResolvedValue({ available: true, items: [] }),
    sendEvents: vi.fn().mockResolvedValue({ delivered: true, result: { accepted: 1 } }),
    savePreferences: vi.fn().mockResolvedValue({ synced: true }),
    updateStock: vi.fn(),
  };
  return { app: createApp({ catalog, reco, auth: AUTH }), reco };
}

describe('sign-in', () => {
  it('signs a villager of the data in with the demo password, and says who is signed in', async () => {
    const { app } = makeApp();
    const agent = request.agent(app);
    expect((await agent.get('/api/auth/me')).body).toMatchObject({ signed_in: false, demo_sign_in: true });
    const response = await agent.post('/api/auth/login').send({ villager_id: 'v-0003', password: 'demo-pass' });
    expect(response.body).toEqual({ signed_in: true, villager_id: 'V-0003', role: 'villager' });
    expect(response.headers['set-cookie'][0]).toMatch(/^fs_session=.+; Path=\/; HttpOnly; SameSite=Lax/);
    expect((await agent.get('/api/auth/me')).body).toMatchObject({ signed_in: true, villager_id: 'V-0003', role: 'villager' });
    await agent.post('/api/auth/logout');
    expect((await agent.get('/api/auth/me')).body.signed_in).toBe(false);
  });

  it('refuses a wrong password, an unknown villager and a forged cookie', async () => {
    const { app } = makeApp();
    expect((await request(app).post('/api/auth/login').send({ villager_id: 'V-0003', password: 'nope' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ villager_id: 'V-9999', password: 'demo-pass' })).status).toBe(401);
    const forged = Buffer.from(JSON.stringify({ sub: 'V-0003', role: 'staff', exp: Date.now() + 1e6 })).toString('base64url');
    const me = await request(app).get('/api/auth/me').set('Cookie', `fs_session=${forged}.bad`);
    expect(me.body.signed_in).toBe(false);
  });

  it('creates an account with the next id, declared to the recommendation system', async () => {
    const { app, reco } = makeApp();
    expect((await request(app).post('/api/auth/register').send({ password: 'short' })).body.error.code).toBe('weak_password');
    const agent = request.agent(app);
    const created = await agent.post('/api/auth/register').send({ password: 'island-2026' });
    expect(created.status).toBe(201);
    expect(created.body.villager_id).toBe('V-1001');
    expect(reco.savePreferences).toHaveBeenCalledWith('V-1001', { diets: [], allergens: [], favorite_categories: [] });
    expect((await request(app).post('/api/auth/register').send({ password: 'island-2027' })).body.villager_id).toBe('V-1002');
    expect((await request(app).post('/api/auth/login').send({ villager_id: 'V-1001', password: 'island-2026' })).status).toBe(200);
  });

  it('replaces the demo password once the villager chose their own', async () => {
    const { app } = makeApp();
    const agent = await as(app, 'V-0004');
    expect((await agent.post('/api/auth/password').send({ password: 'my-own-secret' })).body).toEqual({ changed: true });
    expect((await request(app).post('/api/auth/login').send({ villager_id: 'V-0004', password: 'demo-pass' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ villager_id: 'V-0004', password: 'my-own-secret' })).status).toBe(200);
    expect((await request(app).post('/api/auth/password').send({ password: 'whatever-123' })).status).toBe(401);
  });

  it('slows down password guessing', async () => {
    const { app } = makeApp();
    const tries = [];
    for (let index = 0; index < 9; index += 1) {
      tries.push((await request(app).post('/api/auth/login').send({ villager_id: 'V-0005', password: `guess-${index}` })).status);
    }
    expect(tries.slice(0, 8).every((status) => status === 401)).toBe(true);
    expect(tries[8]).toBe(429);
  });

  it('keeps the password hashed in the server data', () => {
    const store = createStore();
    const auth = createAuth({ store });
    auth.register('island-2026');
    const saved = JSON.stringify(store.data.accounts);
    expect(saved).not.toContain('island-2026');
    expect(Object.values(store.data.accounts)[0]).toMatchObject({ salt: expect.any(String), hash: expect.any(String) });
    expect(readCookies('a=1; fs_session=x%2Ey')).toEqual({ a: '1', fs_session: 'x.y' });
  });
});

describe('access rules', () => {
  it('needs an account to order, and orders for the signed-in villager only', async () => {
    const { app } = makeApp();
    const items = [{ product_id: 'FS-0001', quantity: 1 }];
    expect((await request(app).post('/api/orders').send({ villager_id: 'V-0003', items })).status).toBe(401);
    const order = (await (await as(app)).post('/api/orders').send({ villager_id: 'V-0005', items })).body.order;
    expect(order.villager_id).toBe('V-0003');
    expect((await (await as(app, 'V-0004')).get(`/api/orders/${order.id}`)).status).toBe(404);
    expect((await (await as(app)).get(`/api/orders/${order.id}`)).status).toBe(200);
    expect((await (await as(app, 'V-0004')).post(`/api/payments/simulated/${order.id}`)).status).toBe(404);
  });

  it('keeps each villager to their own data and suggestions', async () => {
    const { app, reco } = makeApp();
    const other = await as(app, 'V-0004');
    expect((await other.put('/api/villagers/V-0003/preferences').send({ allergens: [] })).status).toBe(401);
    expect((await other.delete('/api/villagers/V-0003')).status).toBe(401);
    expect((await other.get('/api/recommendations/usual?user_id=V-0003')).status).toBe(401);
    await request(app).get('/api/recommendations/popular?user_id=V-0003&k=5');
    expect(reco.recommendations).toHaveBeenLastCalledWith('popular', { user_id: undefined, k: '5', product_id: undefined });
  });

  it('refuses events sent for another villager', async () => {
    const { app } = makeApp();
    const event = { event_id: 'e1', type: 'recommendation_shown', user_id: 'V-0003', product_id: 'FS-0001', feature: 'popular', timestamp: '2026-12-06T10:00:00Z' };
    const response = await (await as(app, 'V-0004')).post('/api/events').send({ events: [event] });
    expect(response.body).toMatchObject({ accepted: 0, rejected: [{ reason: 'user_id missing' }] });
    expect((await (await as(app, 'V-0004')).post('/api/events').send({ events: [event], simulated: true })).status).toBe(403);
  });

  it('opens the back-office and its live channel to the staff only', async () => {
    const { app } = makeApp();
    expect((await (await as(app)).get('/api/backoffice/summary')).status).toBe(401);
    expect((await request(app).post('/api/auth/staff').send({ password: 'wrong' })).status).toBe(401);
    expect((await (await as(app, 'staff')).get('/api/backoffice/summary')).status).toBe(200);

    const cookieOf = async (who) => {
      const response = who === 'staff'
        ? await request(app).post('/api/auth/staff').send({ password: 'staff-pass' })
        : await request(app).post('/api/auth/login').send({ villager_id: who, password: 'demo-pass' });
      return response.headers['set-cookie'][0].split(';')[0];
    };
    const { canSubscribe } = app.locals;
    expect(canSubscribe('backoffice', { headers: { cookie: await cookieOf('staff') } })).toBe(true);
    expect(canSubscribe('backoffice', { headers: { cookie: await cookieOf('V-0003') } })).toBe(false);
    const order = (await (await as(app)).post('/api/orders').send({ items: [{ product_id: 'FS-0001', quantity: 1 }] })).body.order;
    expect(canSubscribe(`order:${order.id}`, { headers: { cookie: await cookieOf('V-0003') } })).toBe(true);
    expect(canSubscribe(`order:${order.id}`, { headers: { cookie: await cookieOf('V-0004') } })).toBe(false);
    expect(canSubscribe('stock', { headers: {} })).toBe(true);
  });
});
