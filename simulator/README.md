
# Traffic simulator

## Purpose

The simulator generates realistic villager sessions to feed the back-office and test the Flowshopper system.

## Profiles

Behavior profiles are defined in `profiles.json`.

- Tortimer: performs a few browsing actions and can dismiss suggestions.
- Resetti: uses recommendations only.

## Run

From the repository root:

```bash
python -m simulator.main --sessions 10
```

Generate a reproducible simulation:

```bash
python -m simulator.main --sessions 10 --seed 42
```

## Output

Generated events are stored in:

`simulator/output/events.jsonl`

Each event contains:

- event_id
- event
- user_id
- session_id
- timestamp
- is_simulated

All simulated events are marked with `is_simulated: true`.

## Tests

```bash
python -m pytest simulator/tests/ -v
```
