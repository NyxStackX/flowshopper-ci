# CONTRACT.md

## 1. Version
Current version: 0.2.0 — 2026-12-05

## 2. Changelog
| Version | Date | Change | DECISIONS.md entry |
|---------|------|--------|--------------------|
| 0.2.0 | 2026-12-05 | Web API, events, WebSocket messages and back-office data contract | - |
| 0.1.0 | 2026-11-24 | Initial skeleton | - |

## 3. User profiles
- Tortimer: few steps, simple words, understandable and dismissible suggestions.
- Blathers: screen reader, large contrasted text.
- K.K.: keyboard-only, no mouse-required action and explicit questions.
- Gulliver: easy access to usual products and recent orders.

## 4. Events sent by the site
Events are sent to `POST /api/events` as `{ events: [...], consent: {...} }`. The collector batches events in groups of ten or after two seconds. A rejected event is kept with its reason and never blocks browsing.

| Event | Trigger | Payload | Consent required |
|-------|---------|---------|------------------|
| `browsing` | Product list viewed | `{path, category}` | analytics |
| `search` | Search submitted | `{query, resultCount}` | analytics |
| `add_to_cart` | Product added | `{productId, quantity}` | analytics |
| `recommendation_shown` | Suggestion list displayed | `{feature}` | personalization |
| `recommendation_clicked` | Suggestion opened | `{feature, productId}` | personalization |
| `recommendation_added_to_cart` | Suggestion added | `{feature, productId}` | personalization |
| `recommendation_dismissed` | Suggestion ignored | `{feature, productId}` | personalization |

## 5. Recommendation API
When `RECO_PROXY=true`, the Web team calls `GET /recommendations/{feature}?user_id={id}&k=8` on `RECO_API_URL`. The expected response is `{ "items": [{ "product_id": "FS-0001", "reason": "..." }] }`. The Web team resolves product details and removes unsafe or unavailable products before display. A timeout or non-2xx response activates the local fallback and exposes `source: "fallback"`.

Features are `popular`, `usual`, `buy_again`, `similar`, `picked_for_you` and `cold_start`. Every item has a human-readable `reason`; an error has a stable `error` and a useful reason.

## 6. Villager data
- CSV `user_id` values are the identifiers used by the recommendation system.
- A new villager receives a `V-NEW-XXXXXX` identifier and starts with no history.
- `PATCH /api/me/preferences` accepts `declaredDiets`, `declaredAllergens`, `favoriteCategories`, `personalizationConsent` and `analyticsConsent`.
- The store never infers an allergy, diet, disability or health condition.
- `GET /api/me/data` exports the account's data and `DELETE /api/me` erases the fictitious villager, cart, orders and events.
- The detailed back-office villager view is read-only and pseudonymized; analysts can only see aggregate views while admins can inspect a pseudonymous villager record.

## 7. Real-time messages
Both ports accept a WebSocket connection at `/ws`. Server frames are JSON: `{ "type": "stock.updated|order.updated|cart.updated", "data": {...}, "at": "ISO date" }`. Clients reconnect by creating a new connection and announce live updates in an `aria-live` region.

## 8. Mocks
- `mocks/reco-mock/server.js` stands in for `GET /recommendations/{feature}`.
- `mocks/web-mock/send_events.py` stands in for `POST /api/events`.
- A mock must return the same fields as this contract and is used in CI or when the other team is unavailable.
