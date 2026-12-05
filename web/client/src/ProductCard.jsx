// One product card. With a reason, it is a suggestion: it says why, and can be hidden with "Not now".
import { Link } from 'react-router-dom';
import { trackRecommendation } from './events.js';
import { useCart } from './state/cart.jsx';
import { useVillager } from './state/villager.jsx';
import { basisName, bells, reasonFr } from './fr.js';
import { Icon, LABEL_NAMES, ProductArt, ribbonFor } from './visual.jsx';

export function shortName(product) {
  // The CSV repeats the brand at the start of the name: show it once, above.
  return product.name.startsWith(product.brand)
    ? product.name.slice(product.brand.length).trim()
    : product.name;
}

// feature: set when the card is a suggestion, so clicks and adds are attributed to it.
export default function ProductCard({ product, reason, onDismiss, feature }) {
  const cart = useCart();
  const { villagerId, profile } = useVillager();

  function add() {
    cart.add(product);
    trackRecommendation(profile, villagerId, 'added_to_cart', { productId: product.id, feature }, { urgent: true });
  }

  function open() {
    if (feature) trackRecommendation(profile, villagerId, 'recommendation_clicked', { productId: product.id, feature }, { urgent: true });
  }
  const ribbon = ribbonFor(product);
  const tags = (product.labels || []).filter((label) => label !== 'organic').slice(0, 2);
  return (
    <article className={`card${product.in_stock ? '' : ' card--out'}`}>
      {ribbon && <span className={`ribbon${product.in_stock ? '' : ' ribbon--out'}`}>{ribbon}</span>}
      {onDismiss && (
        <button type="button" className="card__dismiss" onClick={onDismiss}
          aria-label={`Pas maintenant : masquer ${product.name} des suggestions`}>
          <Icon name="X" size={18} weight="bold" />
        </button>
      )}
      <ProductArt product={product} />
      <div className="card__body">
        <p className="card__brand">{product.brand}</p>
        <h3 className="card__name">
          <Link to={`/products/${product.id}`} className="card__link" onClick={open}>{shortName(product)}</Link>
        </h3>
        {reason && <p className="card__reason"><Icon name="Sparkle" size={14} weight="fill" />{reasonFr(reason)}</p>}
      </div>
      <div className="card__price-row">
        <span className="card__unit">{bells(product.unit_price_bells)} {basisName(product.unit_price_basis)}</span>
        <span className="card__price">{bells(product.price_bells)}</span>
      </div>
      <div className="card__footer">
        {tags.length > 0 ? (
          <ul className="tags" aria-label="Labels">
            {tags.map((label) => <li key={label} className="tag">{LABEL_NAMES[label] || label}</li>)}
          </ul>
        ) : <span />}
        {product.in_stock ? (
          <button type="button" className="add-button" onClick={add}
            aria-label={`Ajouter ${product.name} au panier`}>
            <Icon name="Basket" size={20} weight="bold" />
          </button>
        ) : (
          <span className="card__out">Rupture de stock</span>
        )}
      </div>
    </article>
  );
}
