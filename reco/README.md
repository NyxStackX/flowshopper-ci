# Recommendation system (AI team)

Five features: trending and usual products, buy it again, similar products, recommended for you, cold start. Served by a local API defined in `../CONTRACT.md`.

Current state: trending and usual products are served and measured, with the allergen and diet filter, villagers, stock and events. The four other features are not implemented yet.

## Install

From `reco/`:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Then copy the three provided CSV files into `reco/data/`:

```
flowshopper_catalog.csv
flowshopper_orders.csv
flowshopper_users.csv
```

Another folder can be used with the `FLOWSHOPPER_DATA_DIR` environment variable. If a file is missing, the API and the evaluation stop with a message naming it.

## Get the models

The two current features need no training: their scores are computed from the purchase history when the API starts (under a second). Trained models for the next features will be rebuilt from the CSV files with a single command, documented here.

## Run the API

```bash
uvicorn src.api:app --port 8000
```

- `http://localhost:8000/health` - status and contract version
- `http://localhost:8000/docs` - interactive documentation of every route
- `http://localhost:8000/v1/recommendations/usual?user_id=V-0003` - example

## Evaluate

```bash
python -m src.evaluate
```

Results and choices: `docs/MODEL_COMPARISON.md`.

## Test

```bash
pytest --cov=src --cov-fail-under=60
```

The tests use a small fictitious dataset and do not need the provided CSV files.

## Layout

```
src/data.py                     loading of the CSV files
src/allergens.py                allergen and diet filter
src/features/popular_usual.py   feature 1
src/service.py                  service state (villagers, stock, events)
src/api.py                      HTTP API
src/evaluate.py                 common evaluation protocol
tests/                          tests (filter, features, API, cold start, mock alignment)
```
