# INSTRUMENTATION.md

## 1. Purposes

1. Feed the recommendation system with what villagers do with its suggestions, so it can learn and stop suggesting what they hid.
2. Measure whether suggestions help: how often they are opened and added to the cart, per feature.
3. Watch the shop: orders, stock and the health of the data flow, live in the back-office.

Nothing is collected to profile a villager beyond what the recommendation system needs.

## 2. Event catalog

Events for the recommendation system (CONTRACT.md, section 4), with the personalization consent only:

- **recommendation_shown**: a suggestion is displayed in a row, once per display. Payload: villager, product, feature.
- **recommendation_clicked**: the villager opens a suggested product. Payload: villager, product, feature.
- **recommendation_dismissed**: "Not now" on a suggestion. Payload: villager, product, feature.
- **added_to_cart**: a product is added to the cart, from a suggestion (with its feature) or not. Payload: villager, product, feature when there is one.
- **order_confirmed**: sent by the server when the payment webhook confirms an order. Payload: villager, order, products and quantities.

Site events, kept by the store only, with the "help improve the store" consent only:

- **page_viewed**: the path of the page, product and order ids replaced by `:id`.
- **search_performed**: the number of results only, never the words searched.

Every event has an `event_id` (UUID made by the browser) and a `timestamp`. Without the matching consent, the browser sends nothing at all.

## 3. Collection

In the browser (`web/client/src/events.js`):

1. Events wait in a queue and leave in one batch to `POST /api/events`.
2. The batch leaves after 4 seconds, when it reaches 20 events, at once for a click, a dismissal or an add to cart, and when the page is hidden or closed (`sendBeacon`).

On the server (`web/server/events/collector.js`):

1. Every event is checked: known type, id, ISO timestamp, villager id, product in the catalog, valid feature. A wrong event is refused alone, the rest of the batch goes on.
2. An `event_id` already received is ignored.
3. Events are counted for the back-office (the last 5,000 are kept).
4. Events for the recommendation system are forwarded to `POST /v1/events` in batches of 50, in the background. The browser has its answer before that.
5. Events marked `simulated` (section 5 of `docs/SIMULATOR.md`) are counted but never forwarded.

## 4. Failure behavior

- The store never waits for the collection: the answer `202` comes before forwarding.
- Recommendation system down or slow: the batch is retried after 2, 10 and 60 seconds, then dropped and counted as `dropped`.
- The back-office "Data flow" view shows received, forwarded, waiting, retried, dropped, refused and duplicate events, and whether the recommendation system answers.
- A browser that cannot reach the store loses its queue: events are useful, not essential.

## 5. Indicators

In the back-office, live:

- **Sales**: revenue, paid orders, average basket, payments waiting or failed, revenue per hour, best sellers, low stock.
- **Suggestions**: shown, opened, click rate, hidden and added to cart, per feature and in total.
- **Villager data**: villagers with declared preferences, most declared allergens, diets and aisles, number of erasures. Counts only.
- **Data flow**: the collector's counters, events by type, payment provider, live screens.

Each indicator can include or leave out simulated traffic.

## 6. Decisions taken from the data

To be filled during the run of the shop. Examples of questions the indicators answer:

- A feature with a low click rate and many "Not now" is moved lower on the home page or retrained.
- Products often hidden from "Your usual products" point to a wrong reason or a stale history.
- Frequent `dropped` events mean the recommendation system needs more capacity before more traffic.
