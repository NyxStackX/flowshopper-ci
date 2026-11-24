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

> **Current status**: the recommendation API serves "Popular on the island" and "Your usual products"
> (with the allergen and diet filter, villagers, stock and events), measured against the common protocol.
> Both mocks work. The four other features, the site, the back-office and the simulator are still to be
> implemented. Parts that do not work yet are marked **(not implemented yet)** below.

## 2. Prerequisites

| Tool | Version | Used for |
|------|---------|----------|
| Python | 3.11 or newer | Recommendation system (`reco/`) |
| Node.js | 20 or newer | Site, back-office and server (`web/`) |
| Git | any recent version | Cloning |

Minimum machine: any laptop with 4 GB of RAM. No GPU is needed: models are trained on CPU.

## 3. Installation

From a fresh clone:

```bash
git clone <repository-url> flowshopper
cd flowshopper

# Configuration (see section 4)
cp .env.example .env

# Recommendation system
cd reco
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cd ..

# Site, back-office and server
cd web
npm install
cd ..
```

### Provided data

The catalog, the purchase history and the villagers are provided as CSV files. Copy them into
`reco/data/` (they are not committed): `flowshopper_catalog.csv`, `flowshopper_orders.csv`,
`flowshopper_users.csv`. Another folder can be used with `FLOWSHOPPER_DATA_DIR`.

### Obtaining the models

The two features served today need no trained model: their scores are computed from the CSV
files when the API starts. Model weights of the next features will not be committed (they are listed
in `.gitignore`) and will be rebuilt from the CSV files with one command **(not implemented yet)**.

Evaluation protocol and results, from `reco/`: `python -m src.evaluate`, see
[reco/docs/MODEL_COMPARISON.md](reco/docs/MODEL_COMPARISON.md).

## 4. Configuration

All configuration comes from environment variables; nothing is hardcoded. Copy `.env.example`
to `.env` and adapt it. Only test keys are used; no secret is committed.

| Variable | Role | Example value |
|----------|------|---------------|
| `SITE_PORT` | Port of the site | `3000` |
| `BACKOFFICE_PORT` | Port of the back-office | `3001` |
| `DATABASE_URL` | Database of the site (accounts, carts, orders, stock) | `sqlite:./data/flowshopper.db` |
| `RECO_API_URL` | Address of the recommendation API (real one, or `mocks/reco-mock`) | `http://localhost:8000` |
| `RECO_TIMEOUT_MS` | Time the site waits for the recommendation API before running without suggestions | `800` |
| `STRIPE_SECRET_KEY` | Stripe secret key, **test mode only** | `sk_test_xxx` |
| `STRIPE_WEBHOOK_SECRET` | Secret used to verify webhook signatures | `whsec_xxx` |
| `STRIPE_PUBLISHABLE_KEY` | Stripe public key, **test mode only** | `pk_test_xxx` |
| `FLOWSHOPPER_DATA_DIR` | Folder of the provided CSV files (optional) | `reco/data` |
| `RECO_MOCK_PORT` | Port of the mock of the recommendation API | `8000` |
| `RECO_MOCK_MODE` | `normal`, `slow` or `error`, to test the site's fallback | `normal` |

## 5. Launch

One command per part, each from the repository root.

| Part | Command | URL / port |
|------|---------|-----------|
| Recommendation API | `cd reco && source .venv/bin/activate && uvicorn src.api:app --port 8000` | http://localhost:8000 (`/health`, `/docs`) |
| Site | `cd web && npm run dev` **(not implemented yet: prints a placeholder)** | http://localhost:3000 |
| Back-office | served by the web server **(not implemented yet)** | http://localhost:3001 |
| Simulator | **(not implemented yet)** | - |
| Webhook forwarding | `stripe listen --forward-to localhost:3000/webhooks/stripe` **(route not implemented yet)** | - |
| Mock of the recommendation API | `node mocks/reco-mock/server.js` | http://localhost:8000 |
| Mock of the site's events | `python mocks/web-mock/send_events.py` | sends to `RECO_API_URL` |

Start the recommendation API (or its mock) before the site. If it is unreachable, the site is
meant to keep working without suggestions.

## 6. Tests

```bash
# Recommendation system (filter, features, API, cold start, mock alignment)
cd reco && source .venv/bin/activate && pytest --cov=src --cov-fail-under=60

# Site: unit tests and end-to-end tests (placeholders for now)
cd web && npm run test:unit
cd web && npm run test:e2e
```

The `reco` tests pass (30 tests, 80 % coverage) and use a small fictitious dataset, so they
do not need the CSV files. Both suites run on every push through `.github/workflows/ci.yml`.
The 60 % coverage threshold is enforced on `reco/`, **not yet on `web/`**.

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
| Recommendation system | [reco/README.md](reco/README.md) |
| AI usage disclosure | [AI_USAGE.md](AI_USAGE.md) |

## 8. Team

| Member | Main parts |
|--------|-----------|
| _Name 1_ | _to fill in_ |
| _Name 2_ | _to fill in_ |
| _Name 3_ | _to fill in_ |