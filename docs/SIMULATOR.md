# SIMULATOR.md

## 1. Purpose

The simulator generates realistic user sessions to test the Flowshopper recommendation system and back-office.

It uses existing villagers and products from the project datasets.

## 2. User profiles

Behavior profiles are defined in `profiles.json`.

- **Tortimer**: performs a small number of steps and may dismiss recommendations.
- **Resetti**: primarily interacts with recommendations.
- **Blathers**: accessibility-oriented profile to be implemented, with screen reader and large, high-contrast text behavior.

Each simulated villager is assigned a behavior profile during simulation.

## 3. Data sources

The simulator uses:

- `reco/data/flowshopper_users.csv` for villagers.
- `reco/data/flowshopper_catalog.csv` for products.

Only products with available stock are selected.

## 4. Generated events

The simulator can generate:

- `session_started`
- `recommendations_viewed`
- `product_viewed`
- `recommendation_dismissed`
- `product_added_to_cart`
- `session_ended`

Each event contains:

- `event_id`
- `event`
- `user_id`
- `session_id`
- `timestamp`
- `is_simulated`

Product-related events also contain the relevant product identifier.

## 5. Running the simulator

From the repository root:

```bash
python -m simulator.main --sessions 10
```

To use a fixed random seed:

```bash
python -m simulator.main --sessions 10 --seed 42
```

## 6. Output

Generated events are stored in:

`simulator/output/events.jsonl`

Each line contains one JSON event.

## 7. Simulated session identification

Every generated event contains:

`"is_simulated": true`

This allows the back-office to distinguish simulated activity from real user activity.

## 8. Tests

Run the simulator tests with:

```bash
python -m pytest simulator/tests/ -v
```
