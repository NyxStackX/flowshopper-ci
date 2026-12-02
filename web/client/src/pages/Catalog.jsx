import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { fetchProducts } from '../api.js';
import ProductCard from '../ProductCard.jsx';
import { AisleArt } from '../visual.jsx';

// /aisles lists every product; /aisles/:aisle one aisle.
export default function Catalog() {
  const { aisle } = useParams();
  const [state, setState] = useState({ status: 'loading', items: [], error: '' });

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', items: [], error: '' });
    fetchProducts({ subcategory: aisle })
      .then((items) => alive && setState({ status: 'ready', items, error: '' }))
      .catch((err) => alive && setState({ status: 'error', items: [], error: err.message }));
    return () => { alive = false; };
  }, [aisle]);

  return (
    <div className="container page stack">
      <div className="page-head">
        {aisle && <AisleArt aisle={aisle} />}
        <div>
          <h1 className="title">{aisle || 'All products'}</h1>
          {state.status === 'ready' && <p className="count" role="status">{state.items.length} products</p>}
        </div>
      </div>
      {state.status === 'loading' && <p role="status">Loading the catalog...</p>}
      {state.status === 'error' && (
        <p role="alert" className="alert">The catalog could not be loaded. {state.error}</p>
      )}
      {state.status === 'ready' && (
        <>
          <div className="grid">
            {state.items.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </>
      )}
    </div>
  );
}
