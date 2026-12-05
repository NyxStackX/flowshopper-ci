// Event collection in the browser (docs/INSTRUMENTATION.md).
//
// Events wait in a small queue and leave in one batch: after FLUSH_DELAY_MS, when the queue
// reaches BATCH_SIZE, at once for a click or a dismissal, and when the page is hidden or
// closed. The caller decides consent: recommendation events need personalization, site
// events need analytics. Sending never blocks the page and never throws.
import { sendEvents } from './api.js';

const FLUSH_DELAY_MS = 4000;
const BATCH_SIZE = 20;
let queue = [];
let timer = null;

// crypto.randomUUID only exists on https and localhost: a phone on the local network
// reaches the store over plain http, so there is a fallback.
export function newEventId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function flushEvents() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!queue.length) return;
  const batch = queue;
  queue = [];
  sendEvents(batch);
}

export function track(event, { urgent = false } = {}) {
  queue.push({ event_id: newEventId(), timestamp: new Date().toISOString(), ...event });
  if (urgent || queue.length >= BATCH_SIZE) flushEvents();
  else if (!timer) timer = setTimeout(flushEvents, FLUSH_DELAY_MS);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushEvents);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushEvents();
  });
}

// Recommendation events: only with the personalization consent (CONTRACT.md, section 4).
export function trackRecommendation(profile, villagerId, type, { productId, feature }, options) {
  if (!profile.consents.personalization) return;
  track({ type, user_id: villagerId, product_id: productId, ...(feature ? { feature } : {}) }, options);
}

// Site events: only with the "help improve the store" consent. Nothing about the villager.
export function trackSite(profile, type, details) {
  if (!profile.consents.analytics) return;
  track({ type, ...details });
}
