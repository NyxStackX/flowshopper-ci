# PAYMENT.md

## 1. Provider and test mode

Stripe Checkout, in test mode only. No real card is charged and no real money moves.

- The server refuses to start with a key that is not a test key (`sk_test_...`).
- The catalog gives prices in bells. The store shows them in euros and Stripe charges them at the same rate: 1 bell = 1 euro cent (173 bells = 1,73 €).
- Without `STRIPE_SECRET_KEY`, the store uses its own test payment page (`/pay/<order>`). It builds the same events as Stripe and goes through the same handler, so orders, stock and live updates behave exactly the same. The server log says which provider is used at start-up.

Settings, in the `.env` file at the root:

```
STRIPE_SECRET_KEY=sk_test_...        Stripe dashboard, Developers, API keys (test mode)
STRIPE_WEBHOOK_SECRET=whsec_...      given by "stripe listen" (section 7)
PUBLIC_URL=http://localhost:5173     address of the store in the browser, for Stripe's return pages
```

## 2. Payment flow

1. The villager presses "Pay" in the cart. The store sends the product ids and quantities to `POST /api/orders`, nothing else.
2. The server checks every line against its catalog: product known, quantity from 1 to 20, enough stock. Prices come from the catalog, never from the browser. The order is saved as `pending_payment`.
3. The server opens a Stripe Checkout session with the order lines and `metadata.order_id`, and returns its address. The browser goes to Stripe's page.
4. The villager pays with a test card (`4242 4242 4242 4242`, any future date, any code) or cancels.
5. Stripe sends the villager back to `/orders/<order>`, which shows "Waiting for the payment confirmation".
6. Stripe calls the webhook `POST /webhooks/stripe`. Only this call can mark the order as paid: the return to the store proves nothing.
7. The server marks the order `paid`, takes the products out of stock, tells the recommendation system (`POST /v1/stock`, and `order_confirmed` with consent) and publishes the news over WebSocket.
8. The order page receives `order.updated` live (or by its check every 4 seconds), shows "Order confirmed" and empties the cart. The back-office shows the new order at the same time.

## 3. Webhooks handled

- **checkout.session.completed** with `payment_status: paid`: order `paid`, stock decreased, `order_confirmed` sent with consent, live update to the villager, the back-office and the stock channel.
- **checkout.session.completed** with another status: nothing yet, the order waits for the next event.
- **checkout.session.async_payment_succeeded**: same as a paid `completed`.
- **checkout.session.async_payment_failed**: order `payment_failed`, stock unchanged, live update.
- **checkout.session.expired**: order `payment_failed` with the reason `expired`, stock unchanged, live update.
- Any other type: recorded as handled, no effect.

## 4. Signature verification

The webhook route reads the raw body, before any JSON parsing, and checks the `Stripe-Signature` header with `STRIPE_WEBHOOK_SECRET` (`stripe.webhooks.constructEvent`). A wrong or missing signature gets `400 invalid_signature` and changes nothing. Without the secret, the route answers `503` and accepts nothing.

## 5. Duplicate events

Stripe may send the same event more than once. Every event id handled is saved with the orders (`web/data/store.json`), so it survives a restart. An event seen before gets `200` with `duplicate: true` and has no effect: the stock is decreased once. A paid order also ignores any later failure event.

## 6. Failure cases

- **Stock gone between the cart and the payment**: refused before payment with `409 out_of_stock`, and the cart page says which product.
- **Stock gone between the payment and the webhook**: the payment is taken, so the order is confirmed, stock stays at 0 and the order is flagged `stock_conflict` for the shop.
- **Stripe unreachable when the payment opens**: `502 payment_unavailable`, the order is closed as `payment_failed`, the cart is kept.
- **Card declined or page left**: the order stays `pending_payment` or becomes `payment_failed`; nothing is charged and the cart is kept.
- **Webhook late**: the order page keeps waiting and checks every 4 seconds.
- **Recommendation system down**: the order is confirmed anyway; stock and history updates are lost for it (see `docs/INSTRUMENTATION.md`).

## 7. Local testing

With Stripe, after creating a free account and installing the Stripe CLI:

```bash
stripe login
stripe listen --forward-to localhost:3000/webhooks/stripe
```

1. Copy the `whsec_...` it prints into `STRIPE_WEBHOOK_SECRET`, and the test secret key into `STRIPE_SECRET_KEY`.
2. Restart the store: the log says `payment: stripe`.
3. Pay with `4242 4242 4242 4242`, or `4000 0000 0000 9995` for a declined card.

Without Stripe, leave both keys empty: the cart opens the test payment page, with "Pay (test)" and "Simulate a declined card".

Automated tests (`web/tests/unit/server/checkout.test.js`) cover a signed webhook, a forged signature, a duplicate event, an expired session and an unreachable Stripe, with Stripe's own signing code and no network.
