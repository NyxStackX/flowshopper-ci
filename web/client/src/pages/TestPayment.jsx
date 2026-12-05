// Test payment page, used only when Stripe is not configured. It plays the part of Stripe's
// checkout: the outcome goes through the same server handler as a real Stripe webhook.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fetchOrder, payWithTestProvider } from '../api.js';
import { Icon } from '../visual.jsx';
import { bells } from '../fr.js';

export default function TestPayment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchOrder(id).then(setOrder).catch((cause) => setError(cause.message));
  }, [id]);

  async function finish(outcome) {
    setBusy(true);
    try {
      await payWithTestProvider(id, outcome);
      navigate(`/orders/${id}?checkout=${outcome === 'failed' ? 'failed' : 'success'}`);
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  }

  return (
    <div className="container page stack narrow">
      <div className="stack-sm">
        <p className="pill"><Icon name="ShieldCheck" size={16} />Mode test</p>
        <h1 className="title">Paiement test</h1>
        <p className="lead">Stripe n'est pas configuré sur cette boutique, cette page le remplace. Aucune carte n'est demandée et aucun argent n'est prélevé.</p>
      </div>
      {error && <p role="alert" className="alert">{error}</p>}
      {order && (
        <section className="panel stack-sm" aria-labelledby="pay-title">
          <h2 id="pay-title" className="panel__title">Commande {order.id}</h2>
          <ul className="bullets">
            {order.lines.map((line) => <li key={line.product_id}>{line.quantity} x {line.name}, {bells(line.quantity * line.price_bells)}</li>)}
          </ul>
          <p className="cart__total row-between"><span>Total</span><span>{bells(order.total_bells)}</span></p>
          {order.status === 'pending_payment' ? (
            <div className="row">
              <button type="button" className="button button--dark button--large" onClick={() => finish('succeeded')} disabled={busy}>
                Payer {bells(order.total_bells)} (test)
              </button>
              <button type="button" className="button button--outline button--large" onClick={() => finish('failed')} disabled={busy}>
                Simuler une carte refusée
              </button>
            </div>
          ) : (
            <p className="notice">Cette commande est déjà {order.status === 'paid' ? 'payée' : 'close'}. <Link to={`/orders/${order.id}`}>Voir la commande</Link></p>
          )}
        </section>
      )}
    </div>
  );
}
