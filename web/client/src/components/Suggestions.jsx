// A row of suggestions from one recommendation feature. It hides itself when the
// recommendation system has nothing to show or does not answer: the page stays usable.
import { useEffect, useState } from 'react';
import { fetchRecommendations } from '../api.js';
import { newEventId, trackRecommendation } from '../events.js';
import { useVillager } from '../state/villager.jsx';
import { Link } from 'react-router-dom';
import ProductCard from '../ProductCard.jsx';
import { Icon } from '../visual.jsx';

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

export default function Suggestions({ feature, title, subtitle, params, limit = 6, enabled = true, headingLevel = 2, tone = 'cream', fallback = null }) {
  const { villagerId, profile } = useVillager();
  const [state, setState] = useRecommendations(feature, params, enabled);
  const shown = state.items.slice(0, profile.display.fewerSuggestions ? 3 : limit);

  // Each suggestion counts as shown once per display of the row.
  const shownIds = shown.map((product) => product.id).join(',');
  useEffect(() => {
    if (!shownIds) return;
    for (const productId of shownIds.split(',')) {
      trackRecommendation(profile, villagerId, 'recommendation_shown', { productId, feature });
    }
  }, [shownIds]); // eslint-disable-line react-hooks/exhaustive-deps

  // A feature that has nothing for this villager (no history yet) can hand over to another one.
  if (state.status === 'ready' && shown.length === 0) return fallback;
  if (state.status !== 'ready') return null;
  const Heading = `h${headingLevel}`;

  function dismiss(productId) {
    setState((current) => ({ ...current, items: current.items.filter((item) => item.id !== productId) }));
    trackRecommendation(profile, villagerId, 'recommendation_dismissed', { productId, feature }, { urgent: true });
  }

  return (
    <section aria-labelledby={`${feature}-title`} className={`showcase showcase--${tone}`}>
      <div className="showcase__inner">
        <div className="showcase__panel">
          <Heading id={`${feature}-title`} className="showcase__title">{title}</Heading>
          {subtitle && <p className="showcase__subtitle">{subtitle}</p>}
          <Link to="/aisles" className="button button--dark">
            <Icon name="Storefront" size={20} />Voir la boutique
          </Link>
        </div>
        <div className="showcase__cards">
          {shown.map((product) => (
            <ProductCard key={product.id} product={product} reason={product.reason} feature={feature}
              onDismiss={() => dismiss(product.id)} />
          ))}
        </div>
      </div>
    </section>
  );
}
