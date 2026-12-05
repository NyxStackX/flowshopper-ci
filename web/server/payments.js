// Payment, through Stripe Checkout in test mode. Without Stripe keys, a simulated provider
// stands in: it builds the same events as Stripe and goes through the same handler, so the
// order, stock and live-update logic is identical. See docs/PAYMENT.md.
import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';

// Bells are charged as euro cents in test mode: 173 bells = 1.73 EUR.
const CURRENCY = 'eur';

export function createPayments({ secretKey, webhookSecret, orders, store, stripe }) {
  const client = stripe || (secretKey ? new Stripe(secretKey) : null);
  const provider = client ? 'stripe' : 'simulated';
  const handled = new Set(store.data.paymentEvents);

  // Opens a payment for the order. Returns the page the browser must go to.
  async function startCheckout(order, baseUrl) {
    // Simulated traffic never opens a real Stripe session, even when Stripe is set up.
    if (provider === 'simulated' || order.simulated) {
      orders.attachCheckout(order.id, { provider: 'simulated' });
      return { provider, url: `/pay/${order.id}` };
    }
    const session = await client.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: order.id,
      metadata: { order_id: order.id, villager_id: order.villager_id },
      line_items: order.lines.map((line) => ({
        quantity: line.quantity,
        price_data: { currency: CURRENCY, unit_amount: line.price_bells, product_data: { name: line.name } },
      })),
      success_url: `${baseUrl}/orders/${order.id}?checkout=success`,
      cancel_url: `${baseUrl}/orders/${order.id}?checkout=cancelled`,
    });
    orders.attachCheckout(order.id, { provider, sessionId: session.id });
    return { provider, url: session.url };
  }

  // One payment event, from Stripe or from the simulated provider. Each event id is
  // processed once: Stripe may send the same event again, and that must change nothing.
  function processEvent(event) {
    if (handled.has(event.id)) return { duplicate: true, type: event.type };
    const session = event.data?.object || {};
    const orderId = session.metadata?.order_id || session.client_reference_id;
    let result = { ignored: true };

    if (orderId && orders.get(orderId)) {
      switch (event.type) {
        case 'checkout.session.completed':
          // Card payments are paid at once; slower methods confirm later with async_payment_succeeded.
          if (session.payment_status === 'paid') result = orders.markPaid(orderId, { paymentRef: event.id, provider });
          else result = { waiting: true };
          break;
        case 'checkout.session.async_payment_succeeded':
          result = orders.markPaid(orderId, { paymentRef: event.id, provider });
          break;
        case 'checkout.session.async_payment_failed':
          result = orders.markFailed(orderId, 'payment_failed');
          break;
        case 'checkout.session.expired':
          result = orders.markFailed(orderId, 'expired');
          break;
        default:
          break;
      }
    }

    handled.add(event.id);
    store.data.paymentEvents.push(event.id);
    store.save();
    return { duplicate: false, type: event.type, order: result.order?.id || orderId || null };
  }

  // Stripe webhook: the raw body and its signature must match the endpoint secret,
  // otherwise the event is refused before anything changes.
  function handleStripeWebhook(rawBody, signature) {
    if (provider !== 'stripe' || !webhookSecret) {
      const error = new Error('Stripe webhooks are not configured.');
      error.status = 503;
      throw error;
    }
    let event;
    try {
      event = client.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (cause) {
      const error = new Error(`Invalid signature: ${cause.message}`);
      error.status = 400;
      throw error;
    }
    return processEvent(event);
  }

  // Test page of the simulated provider: "paid" or "failed", as Stripe would report it.
  function simulate(orderId, outcome) {
    const type = outcome === 'failed' ? 'checkout.session.async_payment_failed' : 'checkout.session.completed';
    return processEvent({
      id: `evt_sim_${randomUUID()}`,
      type,
      data: { object: { metadata: { order_id: orderId }, payment_status: outcome === 'failed' ? 'unpaid' : 'paid' } },
    });
  }

  return { provider, startCheckout, processEvent, handleStripeWebhook, simulate };
}
