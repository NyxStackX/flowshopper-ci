# Mocks

Both follow `../CONTRACT.md` (section 8).

## reco-mock

Mock of the recommendation API, used by the Web team.

```bash
node mocks/reco-mock/server.js
```

Listens on `RECO_MOCK_PORT` (default 8000). `RECO_MOCK_MODE=slow` answers after 3 seconds and `RECO_MOCK_MODE=error` always answers 503, to test the site's fallback without suggestions.

The fixtures (`fixtures.json`) come from the real service output. `reco/tests/test_contract_mock.py` checks that they keep the same fields as the real API.

## web-mock

Mock of the site, used by the AI team. Sends a batch of events (with a duplicate and an invalid event) to the API and shows their effect.

```bash
python mocks/web-mock/send_events.py --url http://localhost:8000 --user V-0003
```
