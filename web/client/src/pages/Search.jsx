import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchProducts } from '../api.js';
import { trackSite } from '../events.js';
import { useVillager } from '../state/villager.jsx';
import ProductCard from '../ProductCard.jsx';
import { products } from '../fr.js';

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
      <h1 className="title">{q ? `Résultats pour « ${q} »` : 'Recherche'}</h1>
      {state.status === 'loading' && <p role="status">Recherche en cours...</p>}
      {state.status === 'error' && <p role="alert" className="alert">La recherche a échoué. {state.error}</p>}
      {state.status === 'ready' && q && (
        <p className="count" role="status">
          {products(state.items.length)}
        </p>
      )}
      {state.status === 'ready' && q && state.items.length === 0 && (
        <p>Aucun produit ne correspond. Essayez un autre mot, ou <Link to="/aisles">parcourez les rayons</Link>.</p>
      )}
      <div className="grid">
        {state.items.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </div>
  );
}
