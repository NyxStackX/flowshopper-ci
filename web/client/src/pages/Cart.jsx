import { Link, useLocation } from 'react-router-dom';
import { shortName } from '../ProductCard.jsx';
import { useCart } from '../state/cart.jsx';
import { Icon, ProductArt } from '../visual.jsx';

export default function Cart() {
  const { lines, count, total, setQuantity, remove } = useCart();
  const { state } = useLocation();

  return (
    <div className="container page stack cart">
      <h1 className="title">Your cart</h1>
      {state?.notice && <p role="status" className="notice">{state.notice}</p>}

      {lines.length === 0 ? (
        <div className="empty">
          <span className="aisle-art art--peach" aria-hidden="true"><Icon name="Basket" size={38} weight="duotone" className="art__icon" /></span>
          <p>Your cart is empty. <Link to="/aisles">Browse the aisles</Link> or <Link to="/">see your suggestions</Link>.</p>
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
                <div className="stepper" role="group" aria-label={`Quantity of ${product.name}`}>
                  <button type="button" onClick={() => setQuantity(product.id, quantity - 1)}
                    aria-label={`One less ${product.name}`}>-</button>
                  <span aria-live="polite">{quantity}</span>
                  <button type="button" onClick={() => setQuantity(product.id, quantity + 1)}
                    aria-label={`One more ${product.name}`}>+</button>
                </div>
                <span className="cart__price">{quantity * product.price_bells} bells</span>
                <button type="button" className="link-button" onClick={() => remove(product.id)}
                  aria-label={`Remove ${product.name}`}>Remove</button>
              </li>
            ))}
          </ul>
          <aside aria-label="Summary" className="cart__summary">
            <p className="row-between"><span>{count} {count === 1 ? 'item' : 'items'}</span><span>{total} bells</span></p>
            <p className="row-between cart__total"><span>Total</span><span>{total} bells</span></p>
            <button type="button" className="button button--dark button--large button--block" disabled>
              Pay {total} bells
            </button>
            <p className="muted small">Payment by Stripe in test mode is being added by the server team.</p>
          </aside>
        </div>
      )}
    </div>
  );
}
