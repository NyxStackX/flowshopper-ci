# Recommendation system (AI team)

Five features: trending and usual products, buy it again, similar products, recommended for you, cold start. Served by a local API defined in `../CONTRACT.md`.

Current state: the five features are served and measured (trending and usual products, "Don't forget", similar products, picked for you, cold start), with the allergen and diet filter, villagers, stock and events. Results in `docs/MODEL_COMPARISON.md`.

## Install

From `reco/`:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

The provided CSV files are already in `reco/data/`. Another folder can be used with the `RECO_DATA_DIR` environment variable. If a file is missing, the API and the evaluation stop with a message naming it.

## Get the models

No model file is needed. When the API starts, it computes "Popular" and "Usual", trains "Buy it again" (gradient boosting) and builds the content index of "Similar products", "Picked for you" and "Cold start" from the CSV files.

## Run the API

```bash
uvicorn src.api:app --port 8000
```

- `http://localhost:8000/` - redirects to the interactive documentation of every route
- `http://localhost:8000/health` - status and contract version
- `http://localhost:8000/v1/recommendations/buy_again?user_id=V-0003` - example

## Evaluate

```bash
python scripts/evaluate_feature1.py
python scripts/evaluate_feature2.py
```

Results and choices: `docs/MODEL_COMPARISON.md`.

## Test

```bash
pytest --cov=src --cov-fail-under=60
```

The tests use small fictitious datasets and do not need the provided CSV files.

## Layout

```
src/data.py                     loading of the CSV files
src/allergens.py                allergen and diet filter
src/features/popular_usual.py   feature 1: Popular, Usual
src/features/buy_again.py       feature 2: BuyAgain (logreg, rf, hgb)
src/recommend.py                model ranking + allergen filter
src/evaluation.py               common evaluation protocol and metrics
src/service.py                  service state (models, villagers, stock, events)
src/api.py                      HTTP API
scripts/                        evaluation of each feature
tests/                          tests (filter, features, API, cold start, mock alignment)
```
