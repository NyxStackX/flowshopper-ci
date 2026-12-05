// Order page, where the payment provider sends the villager back. The status comes live
// from the server (WebSocket), with a check every few seconds in case the connection fails:
// only the payment provider's webhook can mark an order as paid.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { fetchOrder } from '../api.js';
import { useLiveChannels } from '../live.js';
import { useCart } from '../state/cart.jsx';
import { Icon } from '../visual.jsx';
import { bells } from '../fr.js';

const POLL_MS = 4000;

const STATUS = {
  pending_payment: { title: 'En attente de la confirmation du paiement', tone: 'notice' },
  paid: { title: 'Commande confirmée', tone: 'success' },
  payment_failed: { title: 'Paiement non abouti', tone: 'alert' },
};

export default function Order() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const cart = useCart();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const cleared = useRef(false);
  const cancelled = params.get('checkout') === 'cancelled';

  const refresh = useCallback(() => {
    fetchOrder(id).then(setOrder).catch((cause) => setError(cause.message));
  }, [id]);

  useEffect(refresh, [refresh]);
  useLiveChannels([`order:${id}`], (message) => {
    if (message.type === 'order.updated') setOrder(message.data);
  }, { onReconnect: refresh });

  // Safety net while waiting: the webhook may arrive before the live connection is open.
  useEffect(() => {
    if (order?.status !== 'pending_payment' || cancelled) return undefined;
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [order?.status, cancelled, refresh]);

  // The cart is emptied only once the payment is confirmed.
  useEffect(() => {
    if (order?.status === 'paid' && !cleared.current) {
      cleared.current = true;
      cart.clear();
    }
  }, [order?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="container page"><p role="alert" className="alert">{error}</p></div>;
  if (!order) return <div className="container page"><p role="status" className="muted">Chargement de votre commande...</p></div>;

  const status = cancelled && order.status === 'pending_payment'
    ? { title: 'Paiement annulé', tone: 'alert' }
    : STATUS[order.status];

  return (
    <div className="container page stack narrow">
      <div className="stack-sm">
        <p className="muted">Commande {order.id}</p>
        <h1 className="title">{status.title}</h1>
      </div>
      <div role="status" className={`order-status order-status--${status.tone}`}>
        <Icon name={order.status === 'paid' ? 'CheckCircle' : order.status === 'payment_failed' || cancelled ? 'Warning' : 'ClockCounterClockwise'} size={28} />
        <p>
          {order.status === 'paid' && `Merci ! Votre paiement de ${bells(order.total_bells)} est confirmé. La boutique prépare votre commande.`}
          {order.status === 'pending_payment' && !cancelled && 'Votre paiement est en cours de confirmation. Cette page se met à jour toute seule.'}
          {order.status === 'pending_payment' && cancelled && 'Rien n\'a été prélevé. Votre panier est conservé : vous pouvez payer à nouveau depuis le panier.'}
          {order.status === 'payment_failed' && 'Rien n\'a été prélevé. Votre panier est conservé : vous pouvez réessayer depuis le panier.'}
        </p>
      </div>
      <section className="panel" aria-labelledby="lines-title">
        <h2 id="lines-title" className="panel__title">Votre commande</h2>
        <ul className="bullets">
          {order.lines.map((line) => <li key={line.product_id}>{line.quantity} x {line.name}, {bells(line.quantity * line.price_bells)}</li>)}
        </ul>
        <p className="cart__total row-between"><span>Total</span><span>{bells(order.total_bells)}</span></p>
      </section>
      <div className="row">
        {order.status === 'paid'
          ? <Link to="/" className="button button--dark">Retour à la boutique</Link>
          : <Link to="/cart" className="button button--dark">Retour au panier</Link>}
      </div>
    </div>
  );
}
