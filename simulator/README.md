# Traffic simulator

Plays villager sessions against the running store so the back-office shows live activity. Simulated sessions are marked as such: the back-office can filter them out, and they never reach the recommendation models.

```bash
node simulator/run.js --sessions 20 --delay 1500
```

Profiles are in `profiles.json`. Details in `../docs/SIMULATOR.md`.
