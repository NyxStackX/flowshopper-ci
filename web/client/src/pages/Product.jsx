import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchProduct } from '../api.js';
import Suggestions from '../components/Suggestions.jsx';
import { shortName } from '../ProductCard.jsx';
import { useCart } from '../state/cart.jsx';
import { useVillager } from '../state/villager.jsx';
import { LABEL_NAMES, ProductArt, ribbonFor } from '../visual.jsx';
import { trackRecommendation } from '../events.js';

// Why this product may not suit the villager, from what they declared only.
export function allergenWarning(product, declared) {
  if (!declared.length) return null;
  if (product.allergens === null) {
    return { title: 'Allergens unknown.', text: 'This product does not list its allergens, and you declared allergies.' };
  }
  const found = product.allergens.filter((allergen) => declared.includes(allergen));
  if (!found.length) return null;
  return {
    title: `Contains ${found.join(', ')}, ${found.length > 1 ? 'allergens' : 'an allergen'} you declared.`,
    text: 'You can still add it, or choose a replacement below.',
  };
}

// Declared diets the product is not labelled for. A missing label means "not checked",
// so this is a note, not an alarm.
export function dietNote(product, diets) {
  const missing = diets.filter((diet) => !product.labels.includes(diet));
  if (!missing.length) return null;
  return `Not labelled ${missing.map((diet) => LABEL_NAMES[diet] || diet).join(', ').toLowerCase()}, a diet you declared.`;
}

export default function Product() {
  const { id } = useParams();
  const { villagerId, profile } = useVillager();
  const cart = useCart();
  const [state, setState] = useState({ status: 'loading', product: null, error: '' });
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState('');

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', product: null, error: '' });
    setAdded('');
    fetchProduct(id)
      .then((product) => alive && setState({ status: 'ready', product, error: '' }))
      .catch((err) => alive && setState({ status: 'error', product: null, error: err.message }));
    return () => { alive = false; };
  }, [id]);

  if (state.status === 'loading') return <p role="status">Loading the product...</p>;
  if (state.status === 'error') {
    return <p role="alert" className="alert">{state.error} <Link to="/aisles">Back to the aisles</Link></p>;
  }

  const { product } = state;
  const warning = allergenWarning(product, profile.allergens);
  const note = dietNote(product, profile.diets);
  const needsReplacement = Boolean(warning || note) || !product.in_stock;

  return (
    <div className="container page stack">
      <nav aria-label="Breadcrumb" className="breadcrumb">
        <Link to="/">Home</Link> <span aria-hidden="true">/</span>{' '}
        <Link to={`/aisles/${encodeURIComponent(product.subcategory)}`}>{product.subcategory}</Link>
      </nav>

      <div className="product">
        <div className="product__media">
          {ribbonFor(product) && <span className={`ribbon ribbon--large${product.in_stock ? '' : ' ribbon--out'}`}>{ribbonFor(product)}</span>}
          <ProductArt product={product} size="large" />
        </div>
        <div className="product__info">
          <div>
            <p className="card__brand">{product.brand}</p>
            <h1 className="product__title">{shortName(product)}</h1>
          </div>
          {product.labels.length > 0 && (
            <ul className="tags" aria-label="Labels">
              {product.labels.map((label) => <li key={label} className="tag">{LABEL_NAMES[label] || label}</li>)}
            </ul>
          )}
          <p className="product__price">
            {product.price_bells} bells <span className="muted">{product.unit_price_bells} bells {product.unit_price_basis}</span>
          </p>
          {warning && (
            <div role="alert" className="alert">
              <strong>{warning.title}</strong> {warning.text}
            </div>
          )}
          {note && <p className="notice notice--soft">{note}</p>}
          {product.description && <p>{product.description}</p>}
          <dl className="facts">
            <dt>Allergens</dt>
            <dd>{product.allergens === null ? 'Not listed' : product.allergens.join(', ') || 'None'}</dd>
            <dt>Labels</dt>
            <dd>{product.labels.length ? product.labels.map((label) => LABEL_NAMES[label] || label).join(', ') : 'None'}</dd>
            {product.nutriscore && <><dt>Nutri-Score</dt><dd>{product.nutriscore}</dd></>}
            <dt>Availability</dt>
            <dd>{product.in_stock ? `In stock, ${product.stock} left` : 'Out of stock'}</dd>
          </dl>
          {product.in_stock ? (
            <div className="row">
              <label htmlFor="qty" className="sr-only">Quantity</label>
              <input id="qty" type="number" min="1" max="99" value={quantity} className="qty"
                onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))} />
              <button type="button" className="button button--dark button--large"
                onClick={() => {
                  cart.add(product, quantity);
                  setAdded(`${quantity} added to your cart.`);
                  trackRecommendation(profile, villagerId, 'added_to_cart', { productId: product.id }, { urgent: true });
                }}>
                Add to cart
              </button>
            </div>
          ) : (
            <p className="card__out">Out of stock</p>
          )}
          {added && <p role="status" className="notice">{added} <Link to="/cart">See the cart</Link></p>}
        </div>
      </div>

      <Suggestions
        feature="similar"
        title={needsReplacement ? 'Replace with' : 'Similar products'}
        subtitle={needsReplacement ? 'Close products that suit what you declared' : undefined}
        params={{ user_id: villagerId, product_id: product.id, k: 3 }}
        limit={3}
      />
    </div>
  );
}
