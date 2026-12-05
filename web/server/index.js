const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const { FlowshopperStore } = require('./store');
const { createEventCollector } = require('./events/collector');
const { handleStripeWebhook } = require('./webhooks/stripe');

const CLIENT_DIR = path.resolve(__dirname, '..', 'client');
const BACKOFFICE_DIR = path.resolve(__dirname, '..', 'backoffice');

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendText(res, status, value, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
  res.end(value);
}

function token() {
  return crypto.randomBytes(24).toString('base64url');
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let length = 0;
    req.on('data', (chunk) => {
      length += chunk.length;
      if (length > limit) {
        reject(Object.assign(new Error('Request body is too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseJson(buffer) {
  if (!buffer.length) return {};
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    throw Object.assign(new Error('Invalid JSON body'), { statusCode: 400 });
  }
}

function safePath(root, requested) {
  const resolved = path.resolve(root, requested);
  return resolved.startsWith(root) ? resolved : null;
}

function sendStatic(res, root, requested) {
  const filePath = safePath(root, requested === '/' ? 'index.html' : requested.slice(1));
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return sendText(res, 404, 'Not found');
  const contentType = filePath.endsWith('.html') ? 'text/html; charset=utf-8' : filePath.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8';
  sendText(res, 200, fs.readFileSync(filePath), contentType);
}

function sessionUser(req, sessions, store) {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : null;
  const cookie = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith('flowshopper_session='));
  const sessionToken = bearer || cookie?.split('=')[1];
  const userId = sessionToken ? sessions.get(sessionToken) : null;
  return userId ? store.getUser(userId) : null;
}

function requireUser(req, res, context) {
  const user = sessionUser(req, context.sessions, context.store);
  if (!user) {
    sendJson(res, 401, { error: 'authentication_required' });
    return null;
  }
  return user;
}

function requireRole(req, res, context, roles = ['admin', 'analyst']) {
  const user = requireUser(req, res, context);
  if (!user) return null;
  if (!roles.includes(user.role)) {
    sendJson(res, 403, { error: 'backoffice_role_required' });
    return null;
  }
  return user;
}

function webSocketFrame(value) {
  const payload = Buffer.from(JSON.stringify(value));
  if (payload.length < 126) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  if (payload.length < 65536) {
    const header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
    return Buffer.concat([header, payload]);
  }
  const header = Buffer.alloc(10);
  header[0] = 0x81;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([header, payload]);
}

function attachWebSockets(server, clients) {
  server.on('upgrade', (req, socket) => {
    const requestUrl = new URL(req.url, 'http://localhost');
    if (requestUrl.pathname !== '/ws' || !req.headers['sec-websocket-key']) {
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    clients.add(socket);
    socket.on('close', () => clients.delete(socket));
    socket.on('error', () => clients.delete(socket));
    socket.on('data', (buffer) => {
      if (buffer[0] === 0x88) socket.end();
    });
  });
}

function broadcast(clients, type, data) {
  const frame = webSocketFrame({ type, data, at: new Date().toISOString() });
  for (const socket of clients) {
    if (socket.destroyed) {
      clients.delete(socket);
      continue;
    }
    socket.write(frame);
  }
}

function createApp(options = {}) {
  const store = options.store || new FlowshopperStore();
  const sessions = new Map();
  const clients = new Set();
  const eventCollector = createEventCollector({ store, batchSize: 10 });
  const context = { store, sessions, clients, eventCollector };

  async function requestRecommendationService(userId, feature, query) {
    const fallback = () => store.recommendationCandidates(userId, feature, query.get('productId'));
    const normalizeItems = (items) => items.map((item) => {
      const productId = item.product_id || item.productId || item.product?.id;
      const product = store.product(productId);
      const user = store.getUser(userId);
      if (!product || !store.isSafe(product, user) || product.stock <= 0) return null;
      return { product, reason: item.reason || 'recommended for you', feature };
    }).filter(Boolean);
    const baseUrl = process.env.RECO_API_URL;
    if (!baseUrl || process.env.RECO_PROXY !== 'true') return { items: fallback(), source: 'local' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Number(process.env.RECO_TIMEOUT_MS || 800));
    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/recommendations/${encodeURIComponent(feature)}?user_id=${encodeURIComponent(userId)}&k=8`, { signal: controller.signal });
      if (!response.ok) throw new Error(`recommendation service returned ${response.status}`);
      const payload = await response.json();
      return { items: normalizeItems(payload.items || payload.recommendations || []), source: 'reco-api' };
    } catch (error) {
      return { items: fallback(), source: 'fallback', warning: error.name === 'AbortError' ? 'recommendation_timeout' : 'recommendation_unavailable' };
    } finally {
      clearTimeout(timer);
    }
  }

  async function handleApi(req, res, parsed) {
    const pathname = parsed.pathname;
    const method = req.method;
    const bodyBuffer = method === 'POST' || method === 'PATCH' ? await readBody(req) : Buffer.alloc(0);
    const body = bodyBuffer.length && !pathname.includes('/webhooks/') ? parseJson(bodyBuffer) : {};

    if (method === 'GET' && pathname === '/api/health') return sendJson(res, 200, { status: 'ok', service: 'flowshopper-web', time: new Date().toISOString() });

    if (method === 'POST' && pathname === '/api/auth/login') {
      const user = store.authenticate(body.userId, body.password);
      if (!user) return sendJson(res, 401, { error: 'invalid_credentials' });
      const session = token();
      sessions.set(session, user.id);
      res.setHeader('Set-Cookie', `flowshopper_session=${session}; HttpOnly; SameSite=Lax; Path=/`);
      return sendJson(res, 200, { user, token: session });
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      const user = store.createVillager(body);
      const session = token();
      sessions.set(session, user.id);
      res.setHeader('Set-Cookie', `flowshopper_session=${session}; HttpOnly; SameSite=Lax; Path=/`);
      return sendJson(res, 201, { user, token: session });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const header = req.headers.authorization || '';
      const bearer = header.startsWith('Bearer ') ? header.slice(7) : null;
      if (bearer) sessions.delete(bearer);
      res.setHeader('Set-Cookie', 'flowshopper_session=; Max-Age=0; HttpOnly; SameSite=Lax; Path=/');
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'GET' && pathname === '/api/products') {
      const user = sessionUser(req, sessions, store);
      const products = store.products({ query: parsed.searchParams.get('q') || '', category: parsed.searchParams.get('category') || '', userId: user?.id || '', limit: parsed.searchParams.get('limit') || 60 });
      return sendJson(res, 200, { products, categories: [...new Set(store.catalog.map((product) => product.category))].sort() });
    }

    if (method === 'GET' && pathname === '/api/search') {
      const user = sessionUser(req, sessions, store);
      const products = store.products({ query: parsed.searchParams.get('q') || '', userId: user?.id || '', limit: 50 });
      return sendJson(res, 200, { products, personalized: Boolean(user?.personalizationConsent) });
    }

    if (method === 'GET' && pathname === '/api/me') {
      const user = requireUser(req, res, context);
      return user ? sendJson(res, 200, { user: store.publicUser(user), cart: store.getCart(user.id) }) : undefined;
    }

    if (method === 'GET' && pathname === '/api/me/data') {
      const user = requireUser(req, res, context);
      return user ? sendJson(res, 200, store.exportUserData(user.id)) : undefined;
    }

    if (method === 'DELETE' && pathname === '/api/me') {
      const user = requireUser(req, res, context);
      if (!user) return undefined;
      const erased = store.eraseUser(user.id);
      for (const [session, userId] of sessions.entries()) if (userId === user.id) sessions.delete(session);
      return sendJson(res, 200, { erased });
    }

    if (method === 'PATCH' && pathname === '/api/me/preferences') {
      const user = requireUser(req, res, context);
      if (!user) return undefined;
      const updated = store.updatePreferences(user.id, body);
      return sendJson(res, 200, { user: updated });
    }

    if (method === 'GET' && pathname === '/api/cart') {
      const user = requireUser(req, res, context);
      return user ? sendJson(res, 200, store.getCart(user.id)) : undefined;
    }

    if (method === 'GET' && pathname === '/api/orders') {
      const user = requireUser(req, res, context);
      return user ? sendJson(res, 200, { orders: store.ordersForUser(user.id) }) : undefined;
    }

    if (method === 'POST' && pathname === '/api/cart/items') {
      const user = requireUser(req, res, context);
      if (!user) return undefined;
      try {
        const cart = store.addToCart(user.id, body.productId, body.quantity);
        eventCollector.collect({ type: 'add_to_cart', userId: user.id, payload: { productId: body.productId, quantity: body.quantity }, consent: body.consent || {} });
        broadcast(clients, 'cart.updated', cart);
        return sendJson(res, 201, cart);
      } catch (error) {
        return sendJson(res, 422, { error: error.message });
      }
    }

    const cartItemMatch = pathname.match(/^\/api\/cart\/items\/([^/]+)$/);
    if (cartItemMatch && (method === 'PATCH' || method === 'DELETE')) {
      const user = requireUser(req, res, context);
      if (!user) return undefined;
      try {
        const cart = store.setCartItem(user.id, decodeURIComponent(cartItemMatch[1]), method === 'DELETE' ? 0 : body.quantity);
        broadcast(clients, 'cart.updated', cart);
        return sendJson(res, 200, cart);
      } catch (error) {
        return sendJson(res, 422, { error: error.message });
      }
    }

    const recommendationMatch = pathname.match(/^\/api\/recommendations\/([^/]+)$/);
    if (recommendationMatch && method === 'GET') {
      const user = requireUser(req, res, context);
      if (!user) return undefined;
      const feature = decodeURIComponent(recommendationMatch[1]);
      const result = await requestRecommendationService(user.id, feature, parsed.searchParams);
      return sendJson(res, 200, { feature, ...result, generatedAt: new Date().toISOString() });
    }

    if (method === 'POST' && pathname === '/api/events') {
      const user = sessionUser(req, sessions, store);
      const events = Array.isArray(body.events) ? body.events : [body];
      const results = events.map((event) => eventCollector.collect({ ...event, userId: event.userId || user?.id || null, consent: event.consent || body.consent || {} }));
      return sendJson(res, 202, { accepted: results.filter((result) => result.accepted).length, rejected: results.filter((result) => !result.accepted).length, pending: eventCollector.pending() });
    }

    if (method === 'POST' && pathname === '/api/orders/checkout') {
      const user = requireUser(req, res, context);
      if (!user) return undefined;
      try {
        const order = store.createPendingOrder(user.id);
        broadcast(clients, 'order.updated', order);
        return sendJson(res, 201, {
          order,
          payment: { mode: 'test', provider: 'stripe-compatible', paymentIntentId: order.paymentIntentId, next: 'POST /api/payments/test/confirm during local development' },
        });
      } catch (error) {
        return sendJson(res, 422, { error: error.message });
      }
    }

    if (method === 'POST' && pathname === '/api/webhooks/stripe') {
      try {
        const result = handleStripeWebhook({ rawBody: bodyBuffer.toString('utf8'), signature: req.headers['stripe-signature'], secret: process.env.STRIPE_WEBHOOK_SECRET, store });
        if (result.order) broadcast(clients, 'stock.updated', { orderId: result.order.id, items: result.order.items });
        return sendJson(res, 200, { received: true, ...result });
      } catch (error) {
        return sendJson(res, error.statusCode || 400, { error: error.message });
      }
    }

    if (method === 'POST' && pathname === '/api/payments/test/confirm') {
      if (process.env.NODE_ENV === 'production') return sendJson(res, 404, { error: 'not_found' });
      const user = requireUser(req, res, context);
      if (!user) return undefined;
      const order = store.orders.find((item) => item.id === body.orderId && item.userId === user.id);
      if (!order) return sendJson(res, 404, { error: 'order_not_found' });
      const event = { id: `evt_test_${crypto.randomBytes(8).toString('hex')}`, type: 'payment_intent.succeeded', data: { object: { id: order.paymentIntentId, metadata: { order_id: order.id } } } };
      try {
        const result = handleStripeWebhook({ rawBody: JSON.stringify(event), signature: '', secret: '', store });
        broadcast(clients, 'stock.updated', { orderId: order.id, items: order.items });
        return sendJson(res, 200, { received: true, ...result });
      } catch (error) {
        return sendJson(res, 422, { error: error.message });
      }
    }

    if (pathname.startsWith('/api/backoffice/')) {
      const user = requireRole(req, res, context);
      if (!user) return undefined;
      const excludeSimulated = parsed.searchParams.get('excludeSimulated') === 'true';
      if (method === 'GET' && pathname === '/api/backoffice/summary') return sendJson(res, 200, store.backofficeSummary({ excludeSimulated }));
      if (method === 'GET' && pathname === '/api/backoffice/villagers') {
        if (!requireRole(req, res, context, ['admin'])) return undefined;
        return sendJson(res, 200, { villagers: store.villagers() });
      }
      if (method === 'GET' && pathname === '/api/backoffice/data-flow') return sendJson(res, 200, store.backofficeSummary({ excludeSimulated }).dataFlow);
      if (method === 'GET' && pathname === '/api/backoffice/recommendations') return sendJson(res, 200, { recommendations: store.backofficeSummary({ excludeSimulated }).recommendations });
      const villagerMatch = pathname.match(/^\/api\/backoffice\/villagers\/([^/]+)$/);
      if (villagerMatch && method === 'GET') {
        if (!requireRole(req, res, context, ['admin'])) return undefined;
        const data = store.villagerData(decodeURIComponent(villagerMatch[1]));
        return data ? sendJson(res, 200, data) : sendJson(res, 404, { error: 'villager_not_found' });
      }
    }

    return sendJson(res, 404, { error: 'not_found' });
  }

  async function handleRequest(req, res, staticDir) {
    res.setHeader('Access-Control-Allow-Origin', process.env.ALLOW_ORIGIN || '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Stripe-Signature');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return sendText(res, 204, '');
    const parsed = new URL(req.url, 'http://localhost');
    try {
      if (parsed.pathname.startsWith('/api/')) return await handleApi(req, res, parsed);
      if (parsed.pathname === '/ws') return sendText(res, 426, 'Use a WebSocket client');
      if (req.method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' });
      return sendStatic(res, staticDir, parsed.pathname);
    } catch (error) {
      console.error(error);
      return sendJson(res, error.statusCode || 500, { error: error.statusCode ? error.message : 'internal_server_error' });
    }
  }

  const siteServer = http.createServer((req, res) => void handleRequest(req, res, CLIENT_DIR));
  const backofficeServer = http.createServer((req, res) => void handleRequest(req, res, BACKOFFICE_DIR));
  attachWebSockets(siteServer, clients);
  attachWebSockets(backofficeServer, clients);

  const close = async () => {
    await eventCollector.close();
    const closeServer = (server) => server.listening ? new Promise((resolve) => server.close(resolve)) : Promise.resolve();
    await Promise.all([closeServer(siteServer), closeServer(backofficeServer)]);
  };

  return { store, sessions, siteServer, backofficeServer, close };
}

function start() {
  const app = createApp();
  const sitePort = Number(process.env.SITE_PORT || 3000);
  const backofficePort = Number(process.env.BACKOFFICE_PORT || 3001);
  app.siteServer.listen(sitePort, () => console.log(`Flowshopper site listening on http://localhost:${sitePort}`));
  app.backofficeServer.listen(backofficePort, () => console.log(`Flowshopper back-office listening on http://localhost:${backofficePort}`));
  return app;
}

if (require.main === module) start();

module.exports = { createApp, start, sendJson, parseJson, webSocketFrame };
