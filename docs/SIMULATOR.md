# SIMULATOR.md

## Profiles

The simulator consumes `simulator/profiles.json`. Each profile represents one of the user
needs from the brief and must keep `simulated: true` on every generated event.

## How to run

The simulator is independent from the Web server. Its output can be sent to `POST /api/events`
using the contract-compatible helper in `mocks/web-mock/send_events.py`.

## Marking simulated sessions

Every generated event includes `simulated: true`. The back-office keeps this flag so the
Recommendations and usage view can exclude simulator data when a real-session indicator is
needed for a decision.
