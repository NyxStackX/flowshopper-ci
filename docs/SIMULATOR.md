# SIMULATOR.md

The simulator plays villager sessions against the running store, so the back-office has live activity to show and the whole chain (suggestions, events, orders, payment, stock, live updates) is exercised.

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
node simulator/run.js --sessions 20 --delay 1500
```

Options:

```
--url        address of the store        default http://localhost:3000 (or SITE_PORT)
--sessions   number of sessions          default 20
--delay      milliseconds between them   default 1500
--villagers  villagers played, from V-0001   default 5 (the mock's); up to 1000 with the real system
```

Each session prints one line: profile, villager, number of events, and the order with its outcome.

## How simulated sessions are marked

- Its event batches carry `simulated: true`; its orders carry `simulated: true`.
- The back-office shows a "Simulated" badge on those orders, and the switch "Include simulated traffic" removes all of them from every figure.
- Simulated events and orders are never sent to the recommendation system: they would teach it habits no villager has.
- Simulated orders always use the test payment, even when Stripe is set up: the simulator never opens a Stripe session.
- They do take products out of stock, like real orders, so stock alerts can be shown during a demo.
