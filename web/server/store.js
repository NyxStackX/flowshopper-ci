const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_DATA_DIR = path.resolve(__dirname, '..', '..', 'reco', 'data');

function parseCsvLine(line) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else {
      cell += character;
    }
  }
  cells.push(cell);
  return cells;
}

function readCsv(filePath) {
  const content = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').trim();
  if (!content) return [];
  const lines = content.split(/\r?\n/);
  const headers = parseCsvLine(lines.shift());
  return lines.filter(Boolean).map((line) => {
    const values = parseCsvLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
  });
}

function list(value) {
  return value ? value.split('|').map((item) => item.trim()).filter(Boolean) : [];
}

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function pseudonym(userId) {
  return `villager-${crypto.createHash('sha256').update(userId).digest('hex').slice(0, 10)}`;
}

class FlowshopperStore {
  constructor(options = {}) {
    this.dataDir = options.dataDir || process.env.RECO_DATA_DIR || DEFAULT_DATA_DIR;
    this.runtimeFile = options.runtimeFile || process.env.FLOWSHOPPER_STATE_FILE || path.resolve(__dirname, '..', 'data', 'flowshopper.json');
    this.catalog = this.loadCatalog();
    this.users = this.loadUsers();
    this.orders = this.loadOrders();
    this.carts = {};
    this.events = [];
    this.webhookEvents = new Set();
    this.userOverrides = {};
    this.loadRuntime();
  }

  loadCatalog() {
    return readCsv(path.join(this.dataDir, 'flowshopper_catalog.csv')).map((row) => ({
      id: row.id,
      name: row.name,
      brand: row.brand,
      category: row.category,
      subcategory: row.subcategory,
      description: row.description,
      size: row.size,
      unit: row.unit,
      priceBells: number(row.price_bells),
      unitPriceBells: number(row.unit_price_bells),
      unitPriceBasis: row.unit_price_basis,
      labels: list(row.labels),
      allergens: list(row.allergens),
      stock: number(row.stock),
      nutrition: {
        energyKcal: number(row.energy_kcal),
        fatG: number(row.fat_g),
        saturatedFatG: number(row.saturated_fat_g),
        sugarsG: number(row.sugars_g),
        saltG: number(row.salt_g),
        proteinG: number(row.protein_g),
        fiberG: number(row.fiber_g),
        nutriscore: row.nutriscore,
      },
    }));
  }

  loadUsers() {
    const users = readCsv(path.join(this.dataDir, 'flowshopper_users.csv')).map((row) => ({
      id: row.user_id,
      password: 'demo',
      role: 'villager',
      declaredDiets: list(row.declared_diets),
      declaredAllergens: list(row.declared_allergens),
      favoriteCategories: list(row.favorite_categories),
      personalizationConsent: false,
      analyticsConsent: false,
      createdAt: new Date().toISOString(),
    }));
    users.push(
      { id: 'nook-admin', password: 'nook', role: 'admin', name: 'Tom Nook', personalizationConsent: false, analyticsConsent: false, createdAt: new Date().toISOString() },
      { id: 'nook-analyst', password: 'analyst', role: 'analyst', name: 'Island analyst', personalizationConsent: false, analyticsConsent: false, createdAt: new Date().toISOString() },
    );
    return users;
  }

  loadOrders() {
    const rows = readCsv(path.join(this.dataDir, 'flowshopper_orders.csv'));
    const grouped = new Map();
    for (const row of rows) {
      const key = row.order_id;
      if (!grouped.has(key)) {
        grouped.set(key, {
          id: key,
          userId: row.user_id,
          orderNumber: number(row.order_number),
          createdAt: row.order_date,
          status: 'paid',
          source: 'history',
          items: [],
        });
      }
      grouped.get(key).items.push({ productId: row.product_id, quantity: number(row.quantity, 1) });
    }
    return [...grouped.values()].map((order) => this.withOrderTotal(order));
  }

  loadRuntime() {
    if (!fs.existsSync(this.runtimeFile)) return;
    try {
      const runtime = JSON.parse(fs.readFileSync(this.runtimeFile, 'utf8'));
      this.carts = runtime.carts || {};
      this.events = runtime.events || [];
      this.userOverrides = runtime.userOverrides || {};
      if (Array.isArray(runtime.orders)) this.orders = runtime.orders;
      if (Array.isArray(runtime.webhookEvents)) this.webhookEvents = new Set(runtime.webhookEvents);
      const stockByProduct = runtime.stockByProduct || {};
      for (const product of this.catalog) {
        if (stockByProduct[product.id] !== undefined) product.stock = stockByProduct[product.id];
      }
      for (const user of this.users) Object.assign(user, this.userOverrides[user.id] || {});
    } catch (error) {
      console.warn(`Could not load persisted Flowshopper state: ${error.message}`);
    }
  }

  persist() {
    try {
      fs.mkdirSync(path.dirname(this.runtimeFile), { recursive: true });
      fs.writeFileSync(this.runtimeFile, JSON.stringify({
        carts: this.carts,
        events: this.events.slice(-5000),
        orders: this.orders,
        webhookEvents: [...this.webhookEvents],
        userOverrides: this.userOverrides,
        stockByProduct: Object.fromEntries(this.catalog.map((product) => [product.id, product.stock])),
      }, null, 2));
    } catch (error) {
      console.warn(`Could not persist Flowshopper state: ${error.message}`);
    }
  }

  getUser(userId) {
    return this.users.find((user) => user.id === userId) || null;
  }

  publicUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      role: user.role,
      name: user.name || user.id,
      declaredDiets: user.declaredDiets || [],
      declaredAllergens: user.declaredAllergens || [],
      favoriteCategories: user.favoriteCategories || [],
      personalizationConsent: Boolean(user.personalizationConsent),
      analyticsConsent: Boolean(user.analyticsConsent),
      pseudonym: pseudonym(user.id),
    };
  }

  authenticate(userId, password) {
    const user = this.getUser(userId);
    return user && user.password === password ? this.publicUser(user) : null;
  }

  createVillager({ password = 'demo', declaredDiets = [], declaredAllergens = [], favoriteCategories = [] }) {
    const id = `V-NEW-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const user = { id, password, role: 'villager', declaredDiets, declaredAllergens, favoriteCategories, personalizationConsent: false, analyticsConsent: false, createdAt: new Date().toISOString() };
    this.users.push(user);
    this.persist();
    return this.publicUser(user);
  }

  updatePreferences(userId, preferences) {
    const user = this.getUser(userId);
    if (!user || user.role !== 'villager') return null;
    const allowed = ['declaredDiets', 'declaredAllergens', 'favoriteCategories'];
    for (const key of allowed) if (Array.isArray(preferences[key])) user[key] = [...new Set(preferences[key].map(String))];
    for (const key of ['personalizationConsent', 'analyticsConsent']) if (typeof preferences[key] === 'boolean') user[key] = preferences[key];
    this.userOverrides[userId] = {
      declaredDiets: user.declaredDiets,
      declaredAllergens: user.declaredAllergens,
      favoriteCategories: user.favoriteCategories,
      personalizationConsent: user.personalizationConsent,
      analyticsConsent: user.analyticsConsent,
    };
    this.persist();
    return this.publicUser(user);
  }

  product(productId) {
    return this.catalog.find((product) => product.id === productId) || null;
  }

  isSafe(product, user) {
    const allergens = new Set(user?.declaredAllergens || []);
    return product && !product.allergens.some((allergen) => allergens.has(allergen));
  }

  products({ query = '', category = '', userId = '', limit = 60 } = {}) {
    const user = this.getUser(userId);
    const normalized = query.trim().toLowerCase();
    return this.catalog.filter((product) => {
      const matchesQuery = !normalized || [product.name, product.brand, product.category, product.subcategory, product.description]
        .join(' ').toLowerCase().includes(normalized);
      const matchesCategory = !category || product.category === category;
      return matchesQuery && matchesCategory && this.isSafe(product, user);
    }).slice(0, Math.min(Number(limit) || 60, 200));
  }

  getCart(userId) {
    const items = (this.carts[userId] || []).map((item) => ({
      ...item,
      product: this.product(item.productId),
    })).filter((item) => item.product);
    return { userId, items, totalBells: items.reduce((sum, item) => sum + item.product.priceBells * item.quantity, 0) };
  }

  ordersForUser(userId) {
    return clone(this.orders.filter((order) => order.userId === userId));
  }

  exportUserData(userId) {
    const user = this.getUser(userId);
    if (!user) return null;
    return { user: this.publicUser(user), cart: this.getCart(userId), orders: this.ordersForUser(userId), events: clone(this.events.filter((event) => event.userId === userId)) };
  }

  eraseUser(userId) {
    const index = this.users.findIndex((user) => user.id === userId && user.role === 'villager');
    if (index < 0) return false;
    this.users.splice(index, 1);
    this.orders = this.orders.filter((order) => order.userId !== userId);
    this.events = this.events.filter((event) => event.userId !== userId);
    delete this.carts[userId];
    delete this.userOverrides[userId];
    this.persist();
    return true;
  }

  addToCart(userId, productId, quantity = 1) {
    const user = this.getUser(userId);
    const product = this.product(productId);
    const amount = Math.max(1, Math.floor(Number(quantity) || 1));
    if (!user || user.role !== 'villager') throw new Error('Only villagers can have a cart');
    if (!product || !this.isSafe(product, user)) throw new Error('Product is not available for this villager');
    const current = this.carts[userId] || [];
    const item = current.find((entry) => entry.productId === productId);
    const nextQuantity = (item?.quantity || 0) + amount;
    if (nextQuantity > product.stock) throw new Error('Not enough stock');
    if (item) item.quantity = nextQuantity;
    else current.push({ productId, quantity: amount });
    this.carts[userId] = current;
    this.persist();
    return this.getCart(userId);
  }

  setCartItem(userId, productId, quantity) {
    const product = this.product(productId);
    const current = this.carts[userId] || [];
    const index = current.findIndex((entry) => entry.productId === productId);
    const amount = Math.max(0, Math.floor(Number(quantity) || 0));
    if (!product) throw new Error('Unknown product');
    if (amount > product.stock) throw new Error('Not enough stock');
    if (amount === 0) current.splice(index, 1);
    else if (index >= 0) current[index].quantity = amount;
    else current.push({ productId, quantity: amount });
    this.carts[userId] = current;
    this.persist();
    return this.getCart(userId);
  }

  withOrderTotal(order) {
    return {
      ...order,
      totalBells: order.items.reduce((sum, item) => sum + (this.product(item.productId)?.priceBells || 0) * item.quantity, 0),
    };
  }

  createPendingOrder(userId) {
    const cart = this.getCart(userId);
    if (!cart.items.length) throw new Error('Cart is empty');
    const id = `O-LIVE-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const order = this.withOrderTotal({
      id,
      userId,
      orderNumber: this.orders.filter((item) => item.userId === userId).length + 1,
      createdAt: new Date().toISOString(),
      status: 'pending_payment',
      source: 'online',
      paymentIntentId: `pi_test_${crypto.randomBytes(8).toString('hex')}`,
      items: cart.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    });
    this.orders.push(order);
    this.persist();
    return clone(order);
  }

  confirmOrder(orderId, paymentIntentId) {
    const order = this.orders.find((item) => item.id === orderId || item.paymentIntentId === paymentIntentId);
    if (!order) throw new Error('Order not found');
    if (order.status === 'paid' || order.status === 'confirmed') return clone(order);
    for (const item of order.items) {
      const product = this.product(item.productId);
      if (!product || product.stock < item.quantity) throw new Error(`Insufficient stock for ${item.productId}`);
    }
    for (const item of order.items) this.product(item.productId).stock -= item.quantity;
    order.status = 'paid';
    order.paidAt = new Date().toISOString();
    delete this.carts[order.userId];
    this.persist();
    return clone(order);
  }

  addEvent(event) {
    const stored = {
      id: event.id || `evt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      type: event.type || 'unknown',
      userId: event.userId || null,
      payload: event.payload || {},
      consent: event.consent || null,
      status: event.status || 'accepted',
      reason: event.reason || null,
      simulated: Boolean(event.simulated),
      createdAt: event.createdAt || new Date().toISOString(),
    };
    this.events.push(stored);
    this.persist();
    return clone(stored);
  }

  markWebhookProcessed(eventId) {
    if (this.webhookEvents.has(eventId)) return false;
    this.webhookEvents.add(eventId);
    this.persist();
    return true;
  }

  recommendationCandidates(userId, feature, productId) {
    const user = this.getUser(userId) || { declaredAllergens: [], favoriteCategories: [] };
    const history = this.orders.filter((order) => order.userId === userId && ['paid', 'confirmed'].includes(order.status));
    const counts = new Map();
    const lastSeen = new Map();
    for (const order of history) for (const item of order.items) {
      counts.set(item.productId, (counts.get(item.productId) || 0) + item.quantity);
      lastSeen.set(item.productId, order.createdAt);
    }
    let candidates = this.catalog.map((product) => ({ product, score: 0, reason: 'popular on the island' }));
    if (feature === 'usual' || feature === 'buy_again') {
      candidates = this.catalog.map((product) => ({
        product,
        score: counts.get(product.id) || 0,
        reason: counts.has(product.id) ? `you bought it ${counts.get(product.id)} time${counts.get(product.id) > 1 ? 's' : ''}` : 'popular on the island',
      }));
    } else if (feature === 'similar' && productId) {
      const source = this.product(productId);
      candidates = this.catalog.map((product) => ({
        product,
        score: source && product.id !== source.id && product.category === source.category && product.subcategory === source.subcategory ? 3 : source && product.category === source.category ? 1 : 0,
        reason: source ? `similar to ${source.name}` : 'similar products from the catalog',
      }));
    } else if (feature === 'picked_for_you' || feature === 'cold_start') {
      candidates = this.catalog.map((product) => ({
        product,
        score: (user.favoriteCategories || []).includes(product.category) ? 5 : 0,
        reason: (user.favoriteCategories || []).includes(product.category) ? `matches your ${product.category.toLowerCase()} preference` : 'popular on the island',
      }));
      if (feature === 'picked_for_you') candidates = candidates.map((candidate) => ({ ...candidate, score: candidate.score + (counts.has(candidate.product.id) ? -3 : 1) }));
    } else {
      const islandCounts = new Map();
      for (const order of this.orders) for (const item of order.items) islandCounts.set(item.productId, (islandCounts.get(item.productId) || 0) + item.quantity);
      candidates = this.catalog.map((product) => ({ product, score: islandCounts.get(product.id) || 0, reason: `${islandCounts.get(product.id) || 0} purchases on the island` }));
    }
    return candidates.filter(({ product }) => this.isSafe(product, user) && product.stock > 0)
      .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
      .slice(0, 8)
      .map(({ product, reason }) => ({ product: clone(product), reason, feature, lastSeen: lastSeen.get(product.id) || null }));
  }

  recommendationUsage(events = this.events) {
    const features = ['popular', 'usual', 'buy_again', 'similar', 'picked_for_you', 'cold_start'];
    return features.map((feature) => {
      const featureEvents = events.filter((event) => event.payload?.feature === feature);
      const count = (type) => featureEvents.filter((event) => event.type === type).length;
      return {
        feature,
        displayed: count('recommendation_shown'),
        clicked: count('recommendation_clicked'),
        addedToCart: count('recommendation_added_to_cart'),
        dismissed: count('recommendation_dismissed'),
        discovered: count('recommendation_discovered'),
        neverUsed: count('recommendation_never_used'),
      };
    });
  }

  backofficeSummary({ excludeSimulated = false } = {}) {
    const paidOrders = this.orders.filter((order) => ['paid', 'confirmed'].includes(order.status));
    const sales = new Map();
    let revenueBells = 0;
    let unitsSold = 0;
    for (const order of paidOrders) {
      revenueBells += order.totalBells;
      for (const item of order.items) {
        unitsSold += item.quantity;
        sales.set(item.productId, (sales.get(item.productId) || 0) + item.quantity);
      }
    }
    const topProducts = [...sales.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([productId, quantity]) => ({ product: this.product(productId), quantity }));
    const stockAlerts = this.catalog.filter((product) => product.stock <= 10).sort((a, b) => a.stock - b.stock).slice(0, 12);
    const visibleEvents = excludeSimulated ? this.events.filter((event) => !event.simulated) : this.events;
    const accepted = visibleEvents.filter((event) => event.status === 'accepted').length;
    const rejected = visibleEvents.filter((event) => event.status === 'rejected').length;
    const failed = visibleEvents.filter((event) => event.status === 'failed').length;
    return {
      sales: { orderCount: paidOrders.length, unitsSold, revenueBells, topProducts, stockAlerts },
      dataFlow: { accepted, rejected, failed, total: visibleEvents.length, recent: clone(visibleEvents.slice(-20).reverse()) },
      recommendations: this.recommendationUsage(visibleEvents),
      updatedAt: new Date().toISOString(),
    };
  }

  villagerData(userRef) {
    const user = this.users.find((candidate) => candidate.role === 'villager' && (candidate.id === userRef || pseudonym(candidate.id) === userRef));
    if (!user || user.role !== 'villager') return null;
    const villager = this.publicUser(user);
    delete villager.id;
    return {
      villager,
      purchases: clone(this.orders.filter((order) => order.userId === userId)),
      events: clone(this.events.filter((event) => event.userId === userId).slice(-100).reverse()),
      consents: {
        personalization: Boolean(user.personalizationConsent),
        analytics: Boolean(user.analyticsConsent),
      },
    };
  }

  villagers() {
    return this.users.filter((user) => user.role === 'villager').map((user) => ({
      pseudonym: pseudonym(user.id),
      ref: pseudonym(user.id),
      role: user.role,
      orderCount: this.orders.filter((order) => order.userId === user.id && ['paid', 'confirmed'].includes(order.status)).length,
      eventCount: this.events.filter((event) => event.userId === user.id).length,
    }));
  }
}

module.exports = { FlowshopperStore, parseCsvLine, readCsv, pseudonym };
