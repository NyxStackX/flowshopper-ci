import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { createOrder } from '../api.js';
import { shortName } from '../ProductCard.jsx';
import { useCart } from '../state/cart.jsx';
import { useVillager } from '../state/villager.jsx';
import { Icon, ProductArt } from '../visual.jsx';
import { price, items } from '../fr.js';

export default function Cart() {
  const { lines, count, total, setQuantity, remove } = useCart();
  const { signedIn, profile } = useVillager();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  // The server checks prices and stock, then sends us to the payment page:
  // Stripe's own page in test mode, or the store's test page when Stripe is not set up.
  async function pay() {
    // Paying needs an account; the cart is kept and joins the account at sign-in.
    if (!signedIn) {
      navigate('/connexion?next=/cart');
      return;
    }
    setPaying(true);
    setError('');
    try {
      const answer = await createOrder({
        items: lines.map(({ product, quantity }) => ({ product_id: product.id, quantity })),
        personalization: profile.consents.personalization,
      });
      if (answer.checkout_url.startsWith('/')) navigate(answer.checkout_url);
      else window.location.assign(answer.checkout_url);
    } catch (cause) {
      setError(`Le paiement n'a pas pu démarrer : ${cause.message}`);
      setPaying(false);
    }
  }

  return (
    <div className="container page stack cart">
      <h1 className="title">Votre panier</h1>
      {state?.notice && <p role="status" className="notice">{state.notice}</p>}

      {lines.length === 0 ? (
        <div className="empty">
          <span className="aisle-art art--peach" aria-hidden="true"><Icon name="Basket" size={38} weight="duotone" className="art__icon" /></span>
          <p>Votre panier est vide. <Link to="/aisles">Parcourez les rayons</Link> ou <Link to="/">voyez vos suggestions</Link>.</p>
        </div>
      ) : (
        <div className="cart__layout">
          <ul className="cart__lines">
            {lines.map(({ product, quantity }) => (
              <li key={product.id} className="cart__line">
                <ProductArt product={product} size="thumb" />
                <div className="cart__product">
                  <p className="card__brand">{product.brand}</p>
                  <Link to={`/products/${product.id}`} className="cart__name">{shortName(product)}</Link>
                </div>
                <div className="stepper" role="group" aria-label={`Quantité de ${product.name}`}>
                  <button type="button" onClick={() => setQuantity(product.id, quantity - 1)}
                    aria-label={`Un de moins : ${product.name}`}>-</button>
                  <span aria-live="polite">{quantity}</span>
                  <button type="button" onClick={() => setQuantity(product.id, quantity + 1)}
                    aria-label={`Un de plus : ${product.name}`}>+</button>
                </div>
                <span className="cart__price">{price(quantity * product.price_bells)}</span>
                <button type="button" className="link-button" onClick={() => remove(product.id)}
                  aria-label={`Retirer ${product.name}`}>Retirer</button>
              </li>
            ))}
          </ul>
          <aside aria-label="Récapitulatif" className="cart__summary">
            <p className="row-between"><span>{items(count)}</span><span>{price(total)}</span></p>
            <p className="row-between cart__total"><span>Total</span><span>{price(total)}</span></p>
            <button type="button" className="button button--dark button--large button--block" onClick={pay} disabled={paying}>
              {paying ? 'Ouverture de la page de paiement...' : `Payer ${price(total)}`}
            </button>
            {error && <p role="alert" className="alert">{error}</p>}
            <p className="muted small">Paiement sécurisé par Stripe, en mode test : aucun argent réel n'est prélevé.</p>
          </aside>
        </div>
      )}
    </div>
  );
}
