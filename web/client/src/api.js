// Calls to the store API. Every failure becomes an Error with a message the page can show.
async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error?.message || `The store did not answer (HTTP ${response.status}).`);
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

// Sends events without making the villager wait. sendBeacon also delivers them when
// the page is being closed (bootstrap step W1).
export function sendEvents(events) {
  if (!events.length) return;
  const body = JSON.stringify({ events });
  if (navigator.sendBeacon?.('/api/events', new Blob([body], { type: 'application/json' }))) return;
  fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })
    .catch(() => {});
}
