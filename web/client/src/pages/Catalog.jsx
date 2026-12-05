import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { fetchProducts } from '../api.js';
import ProductCard from '../ProductCard.jsx';
import { AisleArt } from '../visual.jsx';
import { aisleName, products } from '../fr.js';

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
          <h1 className="title">{aisle ? aisleName(aisle) : 'Tous les produits'}</h1>
          {state.status === 'ready' && <p className="count" role="status">{products(state.items.length)}</p>}
        </div>
      </div>
      {state.status === 'loading' && <p role="status">Chargement du catalogue...</p>}
      {state.status === 'error' && (
        <p role="alert" className="alert">Le catalogue n'a pas pu être chargé. {state.error}</p>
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
