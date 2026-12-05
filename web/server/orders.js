// Orders: created when the villager pays, confirmed only by the payment provider's
// webhook. Prices and stock always come from the server's catalog, never from the browser.
import { randomUUID } from 'node:crypto';

const MAX_LINES = 50;
const MAX_QUANTITY = 20;
const VILLAGER_ID = /^V-\d{4,}$/;

export class OrderError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function newOrderId() {
  return `O-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
}

export function createOrders({ byId, store, hub, reco }) {
  const orders = store.data.orders;
  const find = (id) => orders.find((order) => order.id === id);

  function publishOrder(order) {
    hub?.publish(`order:${order.id}`, 'order.updated', order);
    hub?.publish('backoffice', 'order.updated', order);
  }

  // Validates the cart and creates an order waiting for payment.
  function create({ villagerId, items, personalization = false, simulated = false }) {
    if (!VILLAGER_ID.test(villagerId || '')) throw new OrderError(400, 'invalid_parameter', 'villager_id: unknown format.');
    if (!Array.isArray(items) || !items.length) throw new OrderError(400, 'invalid_parameter', 'items: le panier est vide.');
    if (items.length > MAX_LINES) throw new OrderError(400, 'invalid_parameter', `items: at most ${MAX_LINES} lines.`);

    const lines = items.map(({ product_id: productId, quantity }) => {
      const product = byId.get(productId);
      if (!product) throw new OrderError(404, 'unknown_product', `No product with id ${productId}.`);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
        throw new OrderError(400, 'invalid_parameter', `quantity of ${productId}: a whole number from 1 to ${MAX_QUANTITY}.`);
      }
      if (product.stock < quantity) {
        throw new OrderError(409, 'out_of_stock', `Plus que ${product.stock} en stock pour ${product.name}.`);
      }
      return { product_id: product.id, name: product.name, price_bells: product.price_bells, quantity };
    });

    const now = new Date().toISOString();
    const order = {
      id: newOrderId(),
      villager_id: villagerId,
      lines,
      total_bells: lines.reduce((sum, line) => sum + line.price_bells * line.quantity, 0),
      status: 'pending_payment',
      personalization: Boolean(personalization),
      simulated: Boolean(simulated),
      created_at: now,
      updated_at: now,
    };
    orders.push(order);
    store.save();
    publishOrder(order);
    return order;
  }

  // Called once per confirmed payment. Takes the products out of stock, tells the
  // recommendation system, and pushes the news to the browsers.
  function markPaid(orderId, { paymentRef, provider }) {
    const order = find(orderId);
    if (!order) throw new OrderError(404, 'unknown_order', `No order with id ${orderId}.`);
    if (order.status === 'paid') return { order, changed: false };

    for (const line of order.lines) {
      const product = byId.get(line.product_id);
      // The payment is already taken: stock never goes below zero, and a shortage is flagged.
      if (product.stock < line.quantity) order.stock_conflict = true;
      product.stock = Math.max(0, product.stock - line.quantity);
      product.in_stock = product.stock > 0;
      store.data.stock[product.id] = product.stock;
      hub?.publish('stock', 'stock.updated', { product_id: product.id, stock: product.stock, in_stock: product.in_stock });
      reco?.updateStock?.(product.id, product.stock);
    }

    Object.assign(order, { status: 'paid', payment_ref: paymentRef, provider, paid_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    store.save();
    publishOrder(order);

    // The order is always processed. It only feeds the recommendation system with the
    // personalization consent (CONTRACT.md, section 4).
    if (order.personalization && !order.simulated) {
      reco?.sendEvents?.([{
        event_id: paymentRef,
        type: 'order_confirmed',
        user_id: order.villager_id,
        order_id: order.id,
        items: order.lines.map(({ product_id: productId, quantity }) => ({ product_id: productId, quantity })),
        timestamp: order.paid_at,
      }]);
    }
    return { order, changed: true };
  }

  function markFailed(orderId, reason) {
    const order = find(orderId);
    if (!order) throw new OrderError(404, 'unknown_order', `No order with id ${orderId}.`);
    if (order.status === 'paid') return { order, changed: false };
    Object.assign(order, { status: 'payment_failed', failure: reason, updated_at: new Date().toISOString() });
    store.save();
    publishOrder(order);
    return { order, changed: true };
  }

  function attachCheckout(orderId, checkout) {
    const order = find(orderId);
    Object.assign(order, { checkout_session: checkout.sessionId || null, provider: checkout.provider });
    store.save();
    return order;
  }

  return { create, markPaid, markFailed, attachCheckout, get: find, list: () => orders };
}
