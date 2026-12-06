# ARCHITECTURE.md

## 1. Overview

Flowshopper is one repository with two parts that talk over HTTP. The web part (`web/`) is the store, the back-office and their server. The recommendation part (`reco/`) is a local API that the web server calls to get suggestions. Today, the web server reads the catalog from the provided CSV file and serves it to the React store.

```
Browser (React store)  --/api-->  Web server (Express, web/server)  --reads-->  reco/data/flowshopper_catalog.csv
                                          |
                                          +--(coming)--> Recommendation API (reco/, or mocks/reco-mock)
```

The full diagram will be completed as each part is built.

## 2. Components

- **Store** - what villagers see: catalog, product pages, cart. React 18 built with Vite, in `web/client/`. Owner: Web team (Lina).
- **Web server** - store API, sign-in, payment webhook, WebSocket and the call to the recommendation API. Node.js 20 with Express 4, in `web/server/`. Owner: Web team (Lina).
- **Recommendation API** - suggestions with their reason. Python with FastAPI, in `reco/`. Owner: AI team (Loris).
- **Mock of the recommendation API** - same routes with fixed data, so the store works without the AI team's service. Node.js, in `mocks/reco-mock/`. Owner: AI team.

## 3. Data flows

### Browsing and recommendations (fallback included)

1. The store calls `GET /api/products` on the web server (aisle filter, or `q` for search).
   The home page also calls `GET /api/aisles` for the aisle tiles and their number of products.
2. The web server answers from the catalog held in memory, read once from the CSV file at start-up.
3. For suggestions, the store calls `GET /api/recommendations/<feature>` on the web server, never the recommendation API directly.
4. The web server calls the recommendation API (`RECO_API_URL`, the real one or `mocks/reco-mock`) and waits at most `RECO_TIMEOUT_MS` (800 ms by default).
5. On an answer, it adds the catalog fields each card needs (brand, unit price, aisle) and returns `available: true`.
6. On an error, a timeout or no answer, it returns `available: false` with no items. The store then hides the suggestion rows and shows one short message; search, aisles, product pages and the cart keep working.
7. A known villager with no history (`422 not_enough_history`) is not a failure: the row is simply empty.

Personal rows ("Don't forget", "Your usual products", "Redo my usual cart") are only requested once the villager gave the personalization consent. "Popular on the island" is always shown; the villager id is sent with it only so that the recommendation system can remove products with an allergen the villager declared (see DECISIONS.md).

### Preferences, display and "My data"

1. The villager declares allergens, diets and favourite aisles on the first visit (`/welcome`) or in the account (`/account`). They are kept on the device, per villager.
2. The store sends them to `PUT /api/villagers/<id>/preferences`. The web server checks every value against the lists of CONTRACT.md (section 6), then calls `PUT /v1/villagers/<id>/preferences`, or `POST /v1/villagers` for a villager the recommendation system does not know yet.
3. If the recommendation system does not answer, the web server still answers `saved: true, synced: false`, and the store tells the villager to save again later.
4. Product pages use the declared allergens and diets at once, without waiting for the recommendation system: an allergen warning, or a note for a missing diet label, and the "Replace with" row.
5. Display needs set the classes `large-text` and `large-buttons` on the page; "Fewer suggestions" shows three products per row.
6. On "My data" (`/account/data`), the villager sees what is kept, downloads it as JSON, and can erase it. The store calls `DELETE /api/villagers/<id>`, which calls `DELETE /v1/villagers/<id>`. Only when that succeeds are the profile and cart erased on the device; otherwise nothing is erased and the villager can retry.

### Orders and payment

The cart sends product ids and quantities to `POST /api/orders`. The server checks them against its catalog, saves the order as `pending_payment` and opens a Stripe Checkout session in test mode (or its own test payment page when Stripe is not set up). Only the signed webhook `POST /webhooks/stripe` marks an order as paid; it then takes the products out of stock, tells the recommendation system (`POST /v1/stock`, and `order_confirmed` with consent) and publishes the news live. Details and failure cases: `docs/PAYMENT.md`.

### Events

When a villager sees, opens or hides a suggestion, or adds a product to the cart, the browser queues an event and sends the queue in batches to `POST /api/events`, only with the matching consent. The server checks them, counts them for the back-office and forwards the ones for the recommendation system in the background, with retries. Details: `docs/INSTRUMENTATION.md`.

### Real time

The web server opens a WebSocket on `/ws` (same port; Vite forwards it in development). A browser sends `{ "type": "subscribe", "channels": [...] }`, then receives messages `{ channel, type, data, at }`:

- `order:<id>`: `order.updated` with the order, for the order page;
- `stock`: `stock.updated` with `product_id`, `stock`, `in_stock`;
- `backoffice`: `order.updated`, `events.received`, `collector.updated`, `villagers.updated`.

When the connection drops, the browser reconnects after 1, 2, 4... seconds (10 at most) and fetches the state again. The order page also checks the order every 4 seconds while it waits, so a lost message never blocks a villager.

### Accounts and sessions

1. Signed out, a visitor browses, searches and fills a cart (kept in the browser as a guest cart). "Populaires sur l'île" is the same for everyone.
2. Paying, the account, "Mes données", the first visit and order pages need an account: the store sends the visitor to `/connexion` and back afterwards.
3. Villagers of the provided data (`V-0001` to `V-1000`, read from `USERS_PATH`) sign in with their id and the demo password (`DEMO_PASSWORD`) until they choose their own. A new villager creates an account with a password and receives the next id (`V-1001`...), declared at once to the recommendation system.
4. `POST /api/auth/login`, `/register`, `/password`, `/staff` and `/logout` set or clear the `fs_session` cookie: httpOnly, `SameSite=Lax`, signed with HMAC-SHA256 (`SESSION_SECRET`), valid 7 days. Passwords are hashed with scrypt.
5. Every personal route checks the session on the server: an order is always for the signed-in villager; preferences, erasure, personal suggestions and events must name the signed-in villager; an order is only shown to its villager and to the staff; the live channel `order:<id>` follows the same rule and `backoffice` needs the staff session.
6. At sign-in, the guest cart joins the villager's cart.

### Back-office

`/backoffice` is part of the React app, with its own layout and four views: sales and stock, villager data (counts only), data flow, recommendations and usage. Figures come from `GET /api/backoffice/summary` and are fetched again on each live message. It opens with `BACKOFFICE_PASSWORD` (a random one is printed at start-up when it is not set). Every chart has the same figures as a table. A switch leaves out the simulator's traffic (`docs/SIMULATOR.md`).

## 4. Data model

A product is one row of `flowshopper_catalog.csv`, typed by `web/server/catalog.js`:

- numbers: `size`, `price_bells`, `unit_price_bells`, `stock` and the nutrition fields;
- lists: `labels` and `allergens`, split on `|`;
- `allergens` is `null` when the field is empty: unknown, never "no allergen";
- `in_stock` is added: `true` when `stock` is above 0.

An order is `{ id, villager_id, lines: [{ product_id, name, price_bells, quantity }], total_bells, status, personalization, simulated, created_at, paid_at, payment_ref }`, with `status` one of `pending_payment`, `paid`, `payment_failed`.

Accounts (id, password hash, salt), orders, payment events already handled, stock changes, recent events and declared preferences are kept in memory and written to `DATA_FILE` (`web/data/store.json`) at each change, so a restart keeps them. Carts, consents and display needs stay in the browser, per villager.

## 5. Technical choices

- **React with Vite** for the interface, rather than plain HTML (more code by hand for the cart and live updates) or Next.js (heavier for a short project). See DECISIONS.md, 2026-11-27.
- **Express** for the server: small, well known, and the Stripe and WebSocket libraries work with it.
- **One command in development**: `npm run dev` starts the server and Vite together; Vite forwards `/api` calls to the server, so the browser only talks to one address.
- **Fonts and icons installed with npm** (`@fontsource-variable/bricolage-grotesque`, `@phosphor-icons/react`), not loaded from another site: everything runs locally, as the subject requires.
- **Catalog in memory**: 896 products are read once at start-up; a database is not needed to show them.
- **Sign-in**: villager id and password, a signed httpOnly cookie, no third-party service and no personal data asked. See DECISIONS.md, 2026-12-06.

## 6. Performance

To be measured at step 12, on both teams' machines, before and after optimization.

## 7. Known limits

- The catalog is read only at start-up: a change to the CSV file needs a restart of the server.
- Server data is kept in one JSON file (`DATA_FILE`), not yet in a database: fine for one server, not for several at once.
- Carts, consents and display needs are kept in the browser (`localStorage`): they do not follow the villager to another device.
- Search matches words in the name, brand, aisle and description; it does not correct typos yet, and its results are not yet reordered for the villager.
- Without Stripe keys, payment uses the store's test page (docs/PAYMENT.md).
