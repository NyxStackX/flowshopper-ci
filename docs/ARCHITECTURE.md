# ARCHITECTURE.md

## 1. Overview
```text
Browser (site :3000) ──┐
                       ├── web/server ── JSON API ── CSV catalog + local runtime state
Browser (back-office :3001) ─┘       ├── WebSocket live updates
                                     ├── recommendation API (with local fallback)
                                     └── Stripe-compatible test webhook
```

The Node.js server owns accounts, carts, orders, stock, consent, event collection and the back-office read model. The Python recommendation service is optional at runtime; the server remains usable if it is unavailable.

## 2. Components
| Component | Role | Technology | Owner |
|-----------|------|------------|-------|
| `web/server` | API, sessions, carts, orders, payment webhook, WebSocket | Node.js 20 built-ins | Web |
| `web/client` | Accessible grocery store | HTML/CSS/JavaScript | Web |
| `web/backoffice` | Four operational views | HTML/CSS/JavaScript | Web |
| `reco` | Five recommendation features | Python/FastAPI | AI |
| `mocks` | Isolate either team | Node/Python | Both |

## 3. Data flows
### Browsing and recommendations
The browser requests products and recommendations. If the recommendation service times out or returns an error, the server uses popularity, purchase history and stated preferences as a local fallback. Allergens and stock are filtered again by the server.

### Events
The browser sends consent-aware events to the collector. Events are queued, flushed in batches, persisted with an accepted/rejected/failed status and exposed in the Data flow view.

### Payment
Checkout creates a pending order and a test payment intent. Only a verified provider webhook changes the order to `paid`, clears the cart and decrements stock. Duplicate webhook IDs are ignored.

### Real time
The server broadcasts order, cart and stock changes over a small WebSocket implementation. The back-office refreshes its four views after every message.

## 4. Data model
`User`, `Product`, `Cart`, `Order`, `OrderItem`, `Event`, `Consent` and `WebhookEvent`. The provided catalog and history remain CSV inputs; runtime changes are stored in ignored `web/data/flowshopper.json`.

## 5. Technical choices
Node.js built-ins keep the local project installable without a dependency registry. CSV is the source of truth supplied by the brief; the JSON runtime file gives the demo persistence without committing generated data. Sign-in is deliberately simple and fictitious (`demo`, `nook`, `analyst`) because secure authentication is out of scope.

## 6. Performance
Product search is an in-memory filter, recommendation fallback is local, and the recommendation timeout defaults to 800 ms. The back-office reads precomputed aggregates from the in-memory store. A production store would add a database and indexed queries.

## 7. Known limits
The demo has no production password hashing, refresh tokens, database migrations, or real payment capture. Those are explicitly outside the assessed scope of this project.
