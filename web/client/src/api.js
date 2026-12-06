// Calls to the store API. Every failure becomes an Error with a message the page can show.
async function getJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error?.message || `La boutique n'a pas répondu (HTTP ${response.status}).`);
  }
  return response.json();
}

function query(params) {
  const clean = Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return clean.length ? `?${new URLSearchParams(clean)}` : '';
}

export async function fetchProducts(params) {
  return (await getJson(`/api/products${query(params)}`)).items;
}

export async function fetchAisles() {
  return (await getJson('/api/aisles')).items;
}

export function fetchProduct(id) {
  return getJson(`/api/products/${encodeURIComponent(id)}`);
}

// Never throws: suggestions are optional, the store works without them.
export async function fetchRecommendations(feature, params) {
  try {
    return await getJson(`/api/recommendations/${feature}${query(params)}`);
  } catch {
    return { feature, available: false, items: [] };
  }
}

// Sends the declared preferences to the store, which passes them to the recommendation
// system. Never throws: returns { synced, message? }.
export async function savePreferences(villagerId, profile) {
  try {
    return await getJson(`/api/villagers/${encodeURIComponent(villagerId)}/preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        diets: profile.diets, allergens: profile.allergens, favorite_categories: profile.favoriteAisles,
      }),
    });
  } catch (error) {
    return { synced: false, message: error.message };
  }
}

// Erases what the recommendation system keeps about the villager. Throws when it fails,
// so the page can say that nothing was erased.
export function eraseVillagerData(villagerId) {
  return getJson(`/api/villagers/${encodeURIComponent(villagerId)}`, { method: 'DELETE' });
}

// Session of the browser: { signed_in, villager_id, role, demo_sign_in }.
export function fetchSession() {
  return getJson('/api/auth/me');
}

// Sign-in, account creation, back-office sign-in and sign-out. Throws with the server's message.
export function authRequest(url, body) {
  return getJson(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

export function changePassword(password) {
  return authRequest('/api/auth/password', { password });
}

// Creates the order and returns { order, checkout_url, provider }. Throws with the
// server's message when the cart cannot be ordered (stock, payment page unavailable).
export function createOrder(body) {
  return getJson('/api/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

export function fetchOrder(id) {
  return getJson(`/api/orders/${encodeURIComponent(id)}`);
}

export function payWithTestProvider(orderId, outcome) {
  return getJson(`/api/payments/simulated/${encodeURIComponent(orderId)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ outcome }),
  });
}

export function fetchBackofficeSummary(includeSimulated) {
  return getJson(`/api/backoffice/summary${includeSimulated ? '' : '?simulated=exclude'}`);
}

// Sends events without making the villager wait. sendBeacon also delivers them when
// the page is being closed (bootstrap step W1).
export function sendEvents(events) {
  if (!events.length) return;
  const body = JSON.stringify({ events });
  if (navigator.sendBeacon?.('/api/events', new Blob([body], { type: 'application/json' }))) return;
  fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })
    .catch(() => {});
}
