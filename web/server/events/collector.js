const REQUIRED_CONSENT = {
  browsing: 'analytics',
  search: 'analytics',
  recommendation_shown: 'personalization',
  recommendation_clicked: 'personalization',
  recommendation_added_to_cart: 'personalization',
  recommendation_dismissed: 'personalization',
  recommendation_discovered: 'personalization',
  recommendation_never_used: 'personalization',
  add_to_cart: 'analytics',
};

function createEventCollector({ store, batchSize = 10, flushIntervalMs = 2000, onFlush = () => {} }) {
  let queue = [];
  let flushing = false;

  function collect(event) {
    const requiredConsent = REQUIRED_CONSENT[event.type] || null;
    if (requiredConsent && event.consent?.[requiredConsent] !== true) {
      const rejected = store.addEvent({ ...event, status: 'rejected', reason: `missing_${requiredConsent}_consent`, consent: requiredConsent });
      return { accepted: false, event: rejected };
    }
    queue.push(event);
    if (queue.length >= batchSize) void flush();
    return { accepted: true, queued: queue.length };
  }

  async function flush() {
    if (flushing || queue.length === 0) return 0;
    flushing = true;
    const batch = queue;
    queue = [];
    try {
      for (const event of batch) store.addEvent({ ...event, status: 'accepted' });
      await onFlush(batch);
      return batch.length;
    } catch (error) {
      for (const event of batch) store.addEvent({ ...event, status: 'failed', reason: error.message });
      return 0;
    } finally {
      flushing = false;
    }
  }

  const timer = setInterval(() => { void flush(); }, flushIntervalMs);
  timer.unref?.();

  return {
    collect,
    flush,
    pending: () => queue.length,
    close: async () => { clearInterval(timer); await flush(); },
  };
}

module.exports = { createEventCollector, REQUIRED_CONSENT };
