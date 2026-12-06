# SIMULATOR.md

The project has two simulators that share `simulator/profiles.json`:

- **Live traffic** (`simulator/run.js`, Web team): plays sessions against the running store, so the back-office shows live activity. Described in the first part.
- **Session generator** (`simulator/main.py`, AI team): writes sessions of events to a file, without any server, to study and test the recommendation system. Described in the second part.

# Live traffic

The live simulator plays villager sessions against the running store, so the back-office has live activity to show and the whole chain (suggestions, events, orders, payment, stock, live updates) is exercised.

## Profiles

Defined in `simulator/profiles.json`:

- **tortimer**: a few steps, often hides suggestions with "Not now".
- **resetti**: the shortest sessions, uses suggestions only, never searches.
- **isabelle**: regular steps, rebuilds her usual cart from "Your usual products".
- **kk**: many steps, searches the catalog as well as the suggestions.

Each session picks a profile and a villager, asks for suggestions (popular, usual, don't forget), opens, hides or adds some of them, searches if the profile does, sends its events in one batch, then orders and pays (9 times out of 10 with success, otherwise a declined card).

## How to run

Start the recommendation system (or the mock) and the store, then:

```bash
node simulator/run.js --sessions 20 --delay 1500 --password <back-office password>
```

Simulated traffic is only accepted from the shop's staff session: the simulator signs in with the back-office password, given with `--password` or read from `BACKOFFICE_PASSWORD` (environment or `.env`). Without `BACKOFFICE_PASSWORD`, the store prints a random one at start-up.

Options:

```
--url        address of the store        default http://localhost:3000 (or SITE_PORT)
--sessions   number of sessions          default 20
--delay      milliseconds between them   default 1500
--villagers  villagers played, from V-0001   default 5 (the mock's); up to 1000 with the real system
--password   back-office password           default BACKOFFICE_PASSWORD
```

Each session prints one line: profile, villager, number of events, and the order with its outcome.

## How simulated sessions are marked

- Its event batches carry `simulated: true`; its orders carry `simulated: true`.
- The back-office shows a "Simulated" badge on those orders, and the switch "Include simulated traffic" removes all of them from every figure.
- Simulated events and orders are never sent to the recommendation system: they would teach it habits no villager has.
- Simulated orders always use the test payment, even when Stripe is set up: the simulator never opens a Stripe session.
- They do take products out of stock, like real orders, so stock alerts can be shown during a demo.

# Session generator

The Python generator builds realistic sessions from the provided data, for the AI team's tests and analyses. It needs neither the store nor the recommendation API.

## Data sources

- `reco/data/flowshopper_users.csv` for villagers.
- `reco/data/flowshopper_catalog.csv` for products; only products in stock are picked.

Each villager is given one of the profiles of `simulator/profiles.json`.

## Generated events

`session_started`, `recommendations_viewed`, `product_viewed`, `recommendation_dismissed`, `product_added_to_cart` and `session_ended`. Each event has `event_id`, `event`, `user_id`, `session_id`, `timestamp` and `is_simulated: true`; product events also carry the product id.

These names describe sessions for analysis; they are not the events of CONTRACT.md, section 4, which the live simulator and the store send.

## How to run

From the repository root:

```bash
python -m simulator.main --sessions 10
python -m simulator.main --sessions 10 --seed 42
```

The events are written to `simulator/output/events.jsonl`, one JSON event per line. `simulator/sender.py` can post such a file to an endpoint that accepts `{ "events": [...] }`.

## Tests

```bash
python -m pytest simulator/tests/ -v
```
