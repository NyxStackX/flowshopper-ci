# PAYMENT.md

## 1. Provider and test mode
The Web team uses a Stripe-compatible test flow. No real card or real payment is accepted. Local development can use `POST /api/payments/test/confirm`; Stripe CLI can forward signed events to `POST /api/webhooks/stripe`.

## 2. Payment flow
```text
cart -> POST /api/orders/checkout -> pending_payment order
     -> provider test payment -> signed webhook
     -> verify signature + idempotency -> paid order -> decrement stock -> WebSocket update
```

## 3. Webhooks handled
| Event | Effect on order | Effect on stock | Live update |
|-------|-----------------|-----------------|-------------|
| `payment_intent.succeeded` | `pending_payment` -> `paid` | Decrement each item once | `stock.updated`, `order.updated` |
| `checkout.session.completed` | Same transition | Same transition | Same messages |

## 4. Signature verification
The server checks Stripe's `t` timestamp, `v1` HMAC and a five-minute tolerance. Unsigned webhooks are accepted only in local non-production mode.

## 5. Duplicate events
Processed provider event IDs are stored in `webhookEvents`. A repeated ID returns `{ duplicate: true }` and never changes stock a second time.

## 6. Failure cases
Insufficient stock, invalid JSON, missing order identifiers, invalid signatures and unknown orders return explicit errors. A failed payment leaves the order pending and does not decrement stock.

## 7. Local testing
Sign in as `V-0003/demo`, add a product, checkout, then confirm the returned order in the site. For a signed webhook, set `STRIPE_WEBHOOK_SECRET` and use Stripe CLI's forwarding command from the README.
