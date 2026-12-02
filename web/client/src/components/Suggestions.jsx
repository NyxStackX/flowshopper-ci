// A row of suggestions from one recommendation feature. It hides itself when the
// recommendation system has nothing to show or does not answer: the page stays usable.
import { useEffect, useState } from 'react';
import { fetchRecommendations, sendEvents } from '../api.js';
import { useVillager } from '../state/villager.jsx';
import ProductCard from '../ProductCard.jsx';

export function useRecommendations(feature, params, enabled = true) {
  const [state, setState] = useState({ status: 'loading', items: [] });
  const key = JSON.stringify(params);
  useEffect(() => {
    if (!enabled) { setState({ status: 'off', items: [] }); return undefined; }
    let alive = true;
    setState({ status: 'loading', items: [] });
    fetchRecommendations(feature, params).then((answer) => {
      if (alive) setState({ status: answer.available ? 'ready' : 'unavailable', items: answer.items });
    });
    return () => { alive = false; };
  }, [feature, key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return [state, setState];
}

// crypto.randomUUID only exists on https and localhost: a phone on the local network
// reaches the store over plain http, so there is a fallback.
function newEventId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function recommendationEvent(type, villagerId, feature, productId) {
  return {
    event_id: newEventId(),
    type,
    user_id: villagerId,
    product_id: productId,
    feature,
    timestamp: new Date().toISOString(),
  };
}

export default function Suggestions({ feature, title, subtitle, params, limit = 5, enabled = true, headingLevel = 2 }) {
  const { villagerId, profile } = useVillager();
  const [state, setState] = useRecommendations(feature, params, enabled);
  const shown = state.items.slice(0, profile.display.fewerSuggestions ? 3 : limit);

  if (state.status !== 'ready' || shown.length === 0) return null;
  const Heading = `h${headingLevel}`;

  function dismiss(productId) {
    setState((current) => ({ ...current, items: current.items.filter((item) => item.id !== productId) }));
    if (profile.consents.personalization) {
      sendEvents([recommendationEvent('recommendation_dismissed', villagerId, feature, productId)]);
    }
  }

  return (
    <section aria-labelledby={`${feature}-title`} className="section">
      <div className="section__head">
        <div>
          <Heading id={`${feature}-title`} className="section__title">{title}</Heading>
          {subtitle && <p className="section__subtitle">{subtitle}</p>}
        </div>
      </div>
      <div className="grid">
        {shown.map((product) => (
          <ProductCard key={product.id} product={product} reason={product.reason}
            onDismiss={() => dismiss(product.id)} />
        ))}
      </div>
    </section>
  );
}
