const crypto = require('node:crypto');

function verifyStripeSignature(rawBody, signature, secret, toleranceSeconds = 300) {
  if (!secret) return process.env.NODE_ENV !== 'production';
  if (!signature) return false;
  const parts = Object.fromEntries(signature.split(',').map((part) => part.split('=')));
  const timestamp = Number(parts.t);
  const received = parts.v1;
  if (!timestamp || !received || Math.abs(Date.now() / 1000 - timestamp) > toleranceSeconds) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);
  return expectedBuffer.length === receivedBuffer.length && crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
}

function processStripeEvent(event, store) {
  const object = event.data?.object || {};
  const metadata = object.metadata || {};
  const orderId = metadata.order_id || metadata.orderId;
  const paymentIntentId = object.payment_intent || object.id;
  if (['payment_intent.succeeded', 'checkout.session.completed'].includes(event.type)) {
    if (!orderId && !paymentIntentId) throw new Error('Stripe event has no order identifier');
    return store.confirmOrder(orderId, paymentIntentId);
  }
  return null;
}

function handleStripeWebhook({ rawBody, signature, secret, store }) {
  if (!verifyStripeSignature(rawBody, signature, secret)) {
    const error = new Error('Invalid Stripe signature');
    error.statusCode = 400;
    throw error;
  }
  const event = JSON.parse(rawBody);
  if (!event.id) throw new Error('Stripe event has no id');
  if (!store.markWebhookProcessed(event.id)) return { duplicate: true, order: null };
  return { duplicate: false, order: processStripeEvent(event, store) };
}

module.exports = { handleStripeWebhook, verifyStripeSignature, processStripeEvent };
