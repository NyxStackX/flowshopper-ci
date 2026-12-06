# Flowshopper

> The grocery store that knows its villagers.

## 1. Presentation

Flowshopper is the online grocery store of Tom Nook's island. It suggests to each villager
the few products that matter to them (usual products, products to buy again, similar products,
products they might like) instead of making them browse the whole catalog. Every suggestion
comes with a reason, can be dismissed, and never contains a declared allergen.

This repository is a monorepo holding the whole integrated product:

| Folder | Content | Place in the product |
|--------|---------|----------------------|
| `reco/` | Recommendation system and its API (5 features, allergen filter, evaluation) | Serves suggestions to the site and receives villagers' reactions |
| `web/` | Site (`client/`), back-office (`backoffice/`) and server (`server/`) | Shows the suggestions, takes payments, collects events |
| `simulator/` | Traffic simulator and villager profiles | Generates sessions to feed the back-office and test the system |
| `mocks/` | `reco-mock/` (stands in for the recommendation API) and `web-mock/` (stands in for the site's events) | Lets each part run without the other |
| `docs/` | Architecture, accessibility, privacy, payment, instrumentation, simulator and testing docs | Documentation |
| `CONTRACT.md` | Versioned interface contract between site and recommendation system | |
| `DECISIONS.md` | Log of decisions and disagreements | |
| `AI_USAGE.md` | Disclosure of AI usage during the project | |

Everything runs locally. No external AI service is used; the only external service is the
payment provider, in test mode.

> **Current status**: everything in the subject runs. The recommendation API serves "Popular on the
> island", "Your usual products", "Don't forget" (buy it again), "Similar products", "Picked for you"
> and "Cold start", with the allergen and diet filter, villagers, stock and events. The store (in
> French) has sign-in, search, product pages, a cart, suggestions with their reason, first visit,
> declared preferences, "My data", payment through Stripe in test mode, live order confirmation, a
> live back-office and two traffic simulators, and keeps working without suggestions. Search
> reordering is not served yet.

## 2. Prerequisites

| Tool | Version | Used for |
|------|---------|----------|
| Python | 3.11 or newer | Recommendation system (`reco/`) |
| Node.js | 20.19 or newer (or 22.12 or newer) | Site, back-office and server (`web/`) |
| Git | any recent version | Cloning |

Minimum machine: any laptop with 4 GB of RAM. No GPU is needed: models are trained on CPU.

## 3. Installation

From a fresh clone:

```bash
git clone <repository-url> flowshopper
cd flowshopper

cp .env.example .env

cd reco
python3 -m venv .venv
source .venv/bin/activate        
pip install -r requirements.txt
cd ..

cd web
npm install
cd ..
```

### Provided data

The catalog, the purchase history and the villagers are provided as CSV files, committed in
`reco/data/` (fictitious data only): `flowshopper_catalog.csv`, `flowshopper_orders.csv`,
`flowshopper_users.csv`. Another folder can be used with `RECO_DATA_DIR`.

### Obtaining the models

No model file is needed: when the API starts, it computes "Popular" and "Usual", trains
"Buy it again" and builds the content index of the three other features from the CSV files
(about 15 seconds). Model weights are never committed.

Evaluation protocol and results, from `reco/`: `python scripts/evaluate_feature1.py`,
`python scripts/evaluate_feature2.py`, `python scripts/evaluate_similar.py`,
`python scripts/evaluate_feature4.py` and `python scripts/evaluate_feature5.py`, see
[reco/docs/MODEL_COMPARISON.md](reco/docs/MODEL_COMPARISON.md). "Similar products", "Picked for
you" and "Cold start" are also computed at start-up.

## 4. Configuration

All configuration comes from environment variables; nothing is hardcoded. Copy `.env.example`
to `.env` and adapt it. Only test keys are used; no secret is committed.

| Variable | Role | Example value |
|----------|------|---------------|
| `SITE_PORT` | Port of the site | `3000` |
| `BACKOFFICE_PORT` | Not used: the back-office is served by the site at `/backoffice` | `3001` |
| `CLIENT_DEV_PORT` | Port of the React app in development; it forwards `/api` to `SITE_PORT` | `5173` |
| `CATALOG_PATH` | Catalog CSV read by the web server, relative to the repository root | `reco/data/flowshopper_catalog.csv` |
| `DATABASE_URL` | Not used yet: orders, stock changes and counters are kept in `DATA_FILE` | `sqlite:./data/flowshopper.db` |
| `DATA_FILE` | File of the site's data (orders, payment events, counters); empty keeps them in memory | `web/data/store.json` |
| `PUBLIC_URL` | Address of the store in the browser, for Stripe's return pages | `http://localhost:5173` |
| `USERS_PATH` | Villagers of the provided data, who can sign in with the demo password | `reco/data/flowshopper_users.csv` |
| `DEMO_PASSWORD` | Demo password of the provided villagers until they choose their own; empty turns it off | `flowshopper` |
| `BACKOFFICE_PASSWORD` | Password of the back-office; empty: a random one is printed at start-up | `choose-one` |
| `SESSION_SECRET` | Key that signs the session cookies; empty: a random one, sessions end at restart | `a-long-random-text` |
| `RECO_API_URL` | Address of the recommendation API (real one, or `mocks/reco-mock`) | `http://localhost:8000` |
| `RECO_TIMEOUT_MS` | Time the site waits for the recommendation API before running without suggestions | `800` |
| `STRIPE_SECRET_KEY` | Stripe secret key, **test mode only**; empty: the store's test payment page is used | `sk_test_xxx` |
| `STRIPE_WEBHOOK_SECRET` | Secret used to verify webhook signatures | `whsec_xxx` |
| `STRIPE_PUBLISHABLE_KEY` | Stripe public key, **test mode only** | `pk_test_xxx` |
| `RECO_DATA_DIR` | Folder of the provided CSV files (optional) | `reco/data` |
| `RECO_MOCK_PORT` | Port of the mock of the recommendation API | `8000` |
| `RECO_MOCK_MODE` | `normal`, `slow` or `error`, to test the site's fallback | `normal` |

## 5. Launch

One command per part, each from the repository root.

| Part | Command | URL / port |
|------|---------|-----------|
| Recommendation API | `cd reco && source .venv/bin/activate && uvicorn src.api:app --port 8000` | http://localhost:8000 (`/health`, `/docs`) |
| Site | `cd web && npm install && npm run dev` (store API and React app together) | http://localhost:5173 (API on http://localhost:3000) |
| Back-office | served by the web server, with `BACKOFFICE_PASSWORD` | http://localhost:5173/backoffice |
| Simulator | `node simulator/run.js --sessions 20 --password <back-office password>` (see docs/SIMULATOR.md) | - |
| Webhook forwarding | `stripe listen --forward-to localhost:3000/webhooks/stripe` (see docs/PAYMENT.md) | - |
| Mock of the recommendation API | `node mocks/reco-mock/server.js` | http://localhost:8000 |
| Mock of the site's events | `python mocks/web-mock/send_events.py` | sends to `RECO_API_URL` |

Start the recommendation API (or its mock) before the site. If it is unreachable, the site is
meant to keep working without suggestions.

## 6. Tests

```bash
# Recommendation system (filter, features, API, cold start, mock alignment)
cd reco && source .venv/bin/activate && pytest --cov=src --cov-fail-under=60

# Session generator of the AI team
python -m pytest simulator/tests/ -v

# Site: unit tests, then end-to-end and accessibility tests (see docs/TESTING.md)
cd web && npm run test:unit
cd web && npm run test:e2e
```

The `reco` tests pass (63 tests, 92 % coverage) and use small fictitious datasets, so they
do not need the CSV files. The `web` tests (102 unit tests, 47 end-to-end and accessibility tests)
are described in `docs/TESTING.md`. Both suites run on every push through `.github/workflows/ci.yml`,
and the 60 % coverage threshold is enforced on both.

## 7. Documentation

| Document | Link |
|----------|------|
| Interface contract | [CONTRACT.md](CONTRACT.md) |
| Decisions and disagreements | [DECISIONS.md](DECISIONS.md) |
| Architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Accessibility | [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) |
| Privacy | [docs/PRIVACY.md](docs/PRIVACY.md) |
| Payment | [docs/PAYMENT.md](docs/PAYMENT.md) |
| Instrumentation | [docs/INSTRUMENTATION.md](docs/INSTRUMENTATION.md) |
| Simulator | [docs/SIMULATOR.md](docs/SIMULATOR.md) |
| Testing | [docs/TESTING.md](docs/TESTING.md) |
| Model comparison | [reco/docs/MODEL_COMPARISON.md](reco/docs/MODEL_COMPARISON.md) |
| Mockups | [docs/mockups/README.md](docs/mockups/README.md) |
| Recommendation system | [reco/README.md](reco/README.md) |
| AI usage disclosure | [AI_USAGE.md](AI_USAGE.md) |

## 8. Team

| Member | Main parts |
|--------|-----------|
| _Name 1_ | _to fill in_ |
| _Name 2_ | _to fill in_ |
| _Name 3_ | _to fill in_ |