import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchProducts } from '../api.js';
import { trackSite } from '../events.js';
import { useVillager } from '../state/villager.jsx';
import ProductCard from '../ProductCard.jsx';

export default function Search() {
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();
  const { profile } = useVillager();
  const [state, setState] = useState({ status: 'loading', items: [], error: '' });

  useEffect(() => {
    if (!q) { setState({ status: 'ready', items: [], error: '' }); return undefined; }
    let alive = true;
    setState({ status: 'loading', items: [], error: '' });
    fetchProducts({ q })
      .then((items) => {
        if (!alive) return;
        setState({ status: 'ready', items, error: '' });
        // The number of results only: never the words searched.
        trackSite(profile, 'search_performed', { results: items.length });
      })
      .catch((err) => alive && setState({ status: 'error', items: [], error: err.message }));
    return () => { alive = false; };
  }, [q]);

  return (
    <div className="container page stack">
      <h1 className="title">{q ? `Results for "${q}"` : 'Search'}</h1>
      {state.status === 'loading' && <p role="status">Searching...</p>}
      {state.status === 'error' && <p role="alert" className="alert">The search failed. {state.error}</p>}
      {state.status === 'ready' && q && (
        <p className="count" role="status">
          {state.items.length} {state.items.length === 1 ? 'product' : 'products'}
        </p>
      )}
      {state.status === 'ready' && q && state.items.length === 0 && (
        <p>No product matches. Try another word, or <Link to="/aisles">browse the aisles</Link>.</p>
      )}
      <div className="grid">
        {state.items.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </div>
  );
}
