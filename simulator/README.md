# Traffic simulators

Two simulators share `profiles.json`. Details in `../docs/SIMULATOR.md`.

**Live traffic** (Web team) plays villager sessions against the running store, so the back-office shows live activity. Its sessions are marked as simulated: the back-office can filter them out, and they never reach the recommendation models.

```bash
node simulator/run.js --sessions 20 --password <back-office password>
```

**Session generator** (AI team) writes sessions of events to `output/events.jsonl`, without any server, for the AI team's tests and analyses.

```bash
python -m simulator.main --sessions 10 --seed 42
python -m pytest simulator/tests/ -v
```
