// Stripe webhook: verify signature, process each event once, confirm order, decrement stock.
// Mounted before express.json(), because the signature is computed on the raw body.
import express from 'express';

export function stripeWebhookRouter(payments) {
  const router = express.Router();
  router.post('/webhooks/stripe', express.raw({ type: 'application/json', limit: '1mb' }), (req, res) => {
    try {
      const result = payments.handleStripeWebhook(req.body, req.get('stripe-signature'));
      // 200 also for duplicates and ignored types: Stripe must not send them again.
      res.json({ received: true, ...result });
    } catch (error) {
      res.status(error.status || 500).json({ error: { code: error.status === 400 ? 'invalid_signature' : 'webhook_unavailable', message: error.message } });
    }
  });
  return router;
}
