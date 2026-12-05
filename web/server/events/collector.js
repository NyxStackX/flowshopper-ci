// Event collection: consent check, batching, retries, never blocks browsing.
//
// The browser only sends events it has consent for (see client/src/events.js). Here every
// event is checked, counted for the back-office, and the ones meant for the recommendation
// system are forwarded in batches. When it does not answer, the batch is retried later;
// browsing never waits for any of this.

// Events for the recommendation system (CONTRACT.md, section 4).
export const RECO_EVENTS = ['recommendation_shown', 'recommendation_clicked', 'recommendation_dismissed', 'added_to_cart'];
// Events that stay on the site, sent only with the "help improve the store" consent.
export const SITE_EVENTS = ['page_viewed', 'search_performed'];
const RECO_FEATURES = ['popular', 'usual', 'buy_again', 'similar', 'picked_for_you', 'cold_start', 'search'];
const VILLAGER_ID = /^V-\d{4,}$/;
const BATCH_SIZE = 50;
const RETRY_DELAYS_MS = [2000, 10000, 60000];

// Returns null when the event is valid, otherwise the reason.
export function checkEvent(event, byId) {
  if (!event || typeof event !== 'object') return 'not an object';
  if (typeof event.event_id !== 'string' || !event.event_id) return 'event_id missing';
  if (![...RECO_EVENTS, ...SITE_EVENTS].includes(event.type)) return `unknown type ${event.type}`;
  if (Number.isNaN(Date.parse(event.timestamp))) return 'timestamp is not ISO 8601';
  if (SITE_EVENTS.includes(event.type)) return null;
  if (!VILLAGER_ID.test(event.user_id || '')) return 'user_id missing';
  if (!byId.has(event.product_id)) return `unknown product_id ${event.product_id}`;
  if (event.type.startsWith('recommendation_') && !RECO_FEATURES.includes(event.feature)) return 'feature missing';
  if (event.feature && !RECO_FEATURES.includes(event.feature)) return `unknown feature ${event.feature}`;
  return null;
}

export function createCollector({ reco, store, hub, byId, retryDelays = RETRY_DELAYS_MS, schedule = setTimeout }) {
  const seen = new Set(store.data.events.map((event) => event.event_id));
  const stats = { received: 0, rejected: 0, duplicates: 0, forwarded: 0, recoDuplicates: 0, recoRejected: 0, retries: 0, dropped: 0, pending: 0 };
  let lastDelivery = null;

  async function deliver(batch, attempt = 0) {
    const answer = await reco.sendEvents(batch);
    if (answer.delivered) {
      stats.pending -= batch.length;
      stats.forwarded += answer.result?.accepted ?? batch.length;
      stats.recoDuplicates += answer.result?.duplicates ?? 0;
      stats.recoRejected += answer.result?.rejected?.length ?? 0;
      lastDelivery = { ok: true, at: new Date().toISOString() };
    } else if (attempt < retryDelays.length) {
      stats.retries += 1;
      lastDelivery = { ok: false, at: new Date().toISOString(), message: answer.result?.error };
      schedule(() => deliver(batch, attempt + 1), retryDelays[attempt]);
    } else {
      stats.pending -= batch.length;
      stats.dropped += batch.length;
      lastDelivery = { ok: false, at: new Date().toISOString(), message: answer.result?.error };
    }
    hub?.publish('backoffice', 'collector.updated', snapshot());
  }

  function forward(events) {
    if (!reco || !events.length) return;
    stats.pending += events.length;
    for (let start = 0; start < events.length; start += BATCH_SIZE) {
      deliver(events.slice(start, start + BATCH_SIZE));
    }
  }

  // Checks, counts and forwards a batch from a browser (or from the simulator).
  function receive(events, { simulated = false } = {}) {
    const accepted = [];
    const rejected = [];
    events.forEach((event, index) => {
      const reason = checkEvent(event, byId);
      if (reason) {
        rejected.push({ index, event_id: event?.event_id ?? null, reason });
        return;
      }
      if (seen.has(event.event_id)) {
        stats.duplicates += 1;
        return;
      }
      seen.add(event.event_id);
      accepted.push(event);
    });
    stats.received += events.length;
    stats.rejected += rejected.length;

    if (accepted.length) {
      store.addEvents(accepted.map((event) => ({
        event_id: event.event_id, type: event.type, feature: event.feature || null, product_id: event.product_id || null,
        user_id: event.user_id || null, path: event.path || null, timestamp: event.timestamp, simulated,
      })));
      // Simulated traffic feeds the back-office only, never the recommendation models.
      if (!simulated) forward(accepted.filter((event) => RECO_EVENTS.includes(event.type)));
      hub?.publish('backoffice', 'events.received', { count: accepted.length, simulated });
    }
    return { accepted: accepted.length, rejected };
  }

  function snapshot() {
    return { ...stats, last_delivery: lastDelivery };
  }

  return { receive, snapshot };
}
