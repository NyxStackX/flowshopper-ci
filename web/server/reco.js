// Client of the recommendation API (CONTRACT.md, section 5).
// The store must keep working when it is slow or down: every call has a time limit,
// and a failure becomes { available: false } instead of an error for the villager.

export const FEATURES = ['popular', 'usual', 'buy_again', 'similar', 'picked_for_you', 'cold_start'];

export function createRecoClient({ baseUrl, timeoutMs = 800, fetchImpl = fetch }) {
  async function call(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(`${baseUrl}${path}`, { ...options, signal: controller.signal });
      const body = await response.json().catch(() => null);
      return { status: response.status, body };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    // Never throws. Returns { available, items, message? }.
    async recommendations(feature, params) {
      const query = new URLSearchParams(
        Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''),
      );
      try {
        const { status, body } = await call(`/v1/recommendations/${feature}?${query}`);
        if (status === 200 && Array.isArray(body?.items)) return { available: true, items: body.items };
        // A known villager with no history: the feature works, it just has nothing to show.
        if (status === 422) return { available: true, items: [], message: body?.error?.message };
        return { available: false, items: [], message: body?.error?.message || `HTTP ${status}` };
      } catch (error) {
        const message = error.name === 'AbortError' ? `no answer within ${timeoutMs} ms` : error.message;
        return { available: false, items: [], message };
      }
    },

    // Saves the villager's declared preferences (CONTRACT.md, section 6). An unknown
    // villager is declared first. Never throws. Returns { synced, message? }.
    async savePreferences(userId, preferences) {
      const json = { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(preferences) };
      try {
        let { status, body } = await call(`/v1/villagers/${encodeURIComponent(userId)}/preferences`, json);
        if (status === 404) {
          ({ status, body } = await call('/v1/villagers', { ...json, method: 'POST', body: JSON.stringify({ user_id: userId, ...preferences }) }));
        }
        if (status === 200 || status === 201) return { synced: true };
        return { synced: false, message: body?.error?.message || `HTTP ${status}` };
      } catch (error) {
        return { synced: false, message: error.name === 'AbortError' ? `no answer within ${timeoutMs} ms` : error.message };
      }
    },

    // Erases everything the recommendation system keeps about a villager. Never throws.
    // Returns { erased, eventsErased?, message? }. A villager it does not know has nothing to erase.
    async eraseVillager(userId) {
      try {
        const { status, body } = await call(`/v1/villagers/${encodeURIComponent(userId)}`, { method: 'DELETE' });
        if (status === 200) return { erased: true, eventsErased: body?.events_erased ?? 0 };
        if (status === 404) return { erased: true, eventsErased: 0 };
        return { erased: false, message: body?.error?.message || `HTTP ${status}` };
      } catch (error) {
        return { erased: false, message: error.name === 'AbortError' ? `no answer within ${timeoutMs} ms` : error.message };
      }
    },

    // Tells the recommendation system a product's new stock (CONTRACT.md, section 6). Never throws.
    async updateStock(productId, stock) {
      try {
        const { status } = await call('/v1/stock', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product_id: productId, stock }),
        });
        return { synced: status === 200 };
      } catch (error) {
        return { synced: false, message: error.message };
      }
    },

    // Forwards a batch of events. Never throws: the store does not wait for the result.
    async sendEvents(events) {
      try {
        const { status, body } = await call('/v1/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ events }),
        });
        return { delivered: status === 200, result: body };
      } catch (error) {
        return { delivered: false, result: { error: error.message } };
      }
    },
  };
}
