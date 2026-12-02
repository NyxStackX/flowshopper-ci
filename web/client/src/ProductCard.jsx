// One product, as drawn in docs/mockups/01-home-desktop.png.
// With a reason, it is a suggestion: it says why, and can be hidden with "Not now".
import { Link } from 'react-router-dom';
import { useCart } from './state/cart.jsx';

const TINTS = {
  Bakery: 'peach', 'Dairy & Eggs': 'sky', 'Fruits & Vegetables': 'mint', Frozen: 'lilac',
  'Water & Soft Drinks': 'sky', 'Juices & Smoothies': 'peach', 'Meat & Fish': 'rose',
};

export function shortName(product) {
  // The CSV repeats the brand at the start of the name: show it once, above.
  return product.name.startsWith(product.brand)
    ? product.name.slice(product.brand.length).trim()
    : product.name;
}

export default function ProductCard({ product, reason, onDismiss }) {
  const cart = useCart();
  const tint = TINTS[product.subcategory] || 'neutral';
  return (
    <article className="card">
      <div className={`card__image card__image--${tint}`}>
        <span>{product.subcategory}</span>
        {onDismiss && (
          <button type="button" className="card__dismiss" onClick={onDismiss}
            aria-label={`Not now: hide ${product.name} from suggestions`}>
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
              strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        )}
      </div>
      <p className="card__brand">{product.brand}</p>
      <h3 className="card__name">
        <Link to={`/products/${product.id}`} className="card__link">{shortName(product)}</Link>
      </h3>
      {reason && <p className="card__reason">{reason}</p>}
      <div className="card__footer">
        <div>
          <span className="card__price">{product.price_bells} bells</span>
          <span className="card__unit">
            {product.unit_price_bells} bells {product.unit_price_basis}
          </span>
        </div>
        {product.in_stock ? (
          <button type="button" className="button" onClick={() => cart.add(product)}
            aria-label={`Add ${product.name} to cart`}>
            Add
          </button>
        ) : (
          <span className="card__out">Out of stock</span>
        )}
      </div>
    </article>
  );
}
