# DECISIONS.md

Newest first. One entry per decision, with this structure:

1. **Context**: what had to be decided, and why then.
2. **Positions**: what each team wanted, disagreements included.
3. **Decision**: what was decided, and by whom.
4. **Impact**: on each team's work and on the planning.
5. **Contract change**: none, or the new contract version.

## 2026-12-06 - Loris's new features in the contract API

1. **Context**: on 2026-12-06 Loris pushed "Similar products", "Picked for you" and "Cold start" (`feat/similar-products`, merged into `feat/recommendation-api`) and a session generator (`feat/simulator`). His branch started before the 0.3.0 API was merged, so it served the features with its own routes (`/recommendations/{user_id}/usual`, `POST /products/{id}/similar`, ...) and its own data loading.
2. **Positions**: keep both APIs, or serve his models through the routes, error format and filters already used by the store and agreed in CONTRACT.md 0.3.0.
3. **Decision**: his models, tests and evaluation scripts are kept as they are. They are loaded by `RecommendationService` and served as `GET /v1/recommendations/similar`, `/picked_for_you` and `/cold_start`, with the same item fields, the same allergen and diet filter, dismissed suggestions and stock rules as the other features. His own routes are not kept. A feature that cannot load answers `503 feature_unavailable` and does not stop the others. Decided by Lina, to be explained to Loris.
4. **Impact**: the store shows "Choisis pour vous" for villagers with orders, "Pour bien commencer" (cold start) for new villagers, and "Produits similaires" or "Remplacer par" on the product page. Their reasons are translated in `web/client/src/fr.js`. The mock serves the three routes with outputs of the real models. Loris's tests run with the others (`reco/tests/test_similar.py`, `test_picked_for_you.py`, `test_cold_start_model.py`), plus `test_content_features_api.py` for the routes.
5. **Contract change**: 0.4.0.

## 2026-12-06 - Session generator of the AI team

1. **Context**: Loris wrote a Python session generator (`simulator/main.py`) for the AI team, while the store already had a live traffic simulator (`simulator/run.js`) for the back-office.
2. **Positions**: keep one of them, or both with distinct roles.
3. **Decision**: both are kept and share `simulator/profiles.json`. The live simulator plays sessions against the running store and sends the events of CONTRACT.md, section 4. The generator works offline: it reads `flowshopper_users.csv` and `flowshopper_catalog.csv`, gives each villager a behaviour profile and writes sessions to `simulator/output/events.jsonl`, one JSON event per line, each marked `"is_simulated": true`. Its modules are tested with pytest. Decided by Loris (generator) and Lina (both kept).
4. **Impact**: `docs/SIMULATOR.md` describes the two tools. The generator's event names describe sessions for analysis; they are not sent to the recommendation API.
5. **Contract change**: none.

## 2026-12-06 - Two versions of the server and back-office

1. **Context**: on 2026-12-05 in the morning Lina took over Paul's part (server, payment, events, back-office, simulator), which had no code yet. The same evening Paul pushed his own "Server & back-office" to `main`. Both versions touch the same files and cannot work side by side.
2. **Positions**: Paul's version is a plain Node.js server with two ports, a static HTML store and back-office, and two short tests. Lina's version is the React store with Express, Stripe in test mode with signed webhooks, sign-in, live back-office, simulator, 99 unit and 47 end-to-end tests, and follows CONTRACT.md 0.3.0 agreed with the AI team. Paul's contract changes (routes, identifiers, mock) differ from that version.
3. **Decision**: the final branch keeps Lina's version. Paul's commit is merged so that it stays in the history, and his ignore rules for caches and local databases are kept. Decided by Lina, to be explained to Paul.
4. **Impact**: `main` can move to the final branch with no change to the AI team's work. Paul's ideas on user profiles (K.K., keyboard only) are already covered by the accessibility work.
5. **Contract change**: none; CONTRACT.md stays at 0.3.0 with the WebSocket channels of section 7.

## 2026-12-06 - Real sign-in and protected back-office

1. **Context**: until now a "Demo sign-in" list picked the villager, and the back-office was open to anyone. Both were the main limits before the final hand-in.
2. **Positions**: an outside sign-in service (more setup, personal data leaves the island) or a sign-in of our own; e-mail addresses (the provided data has none) or the villager id; one shared password for the provided villagers or none at all.
3. **Decision**: our own sign-in with the villager id and a password, hashed with scrypt, and a signed httpOnly cookie. New villagers create an account and get the next id; the 1000 provided villagers use a demo password (`DEMO_PASSWORD`) until they choose their own. The server checks the session on every personal route and live channel. The back-office and the simulator need `BACKOFFICE_PASSWORD`. Signed out, the store still works for browsing and the cart, which joins the account at sign-in. Decided by Lina.
4. **Impact**: the AI team receives new villagers through `POST /v1/villagers` at account creation, and only the signed-in villager's own events. The simulator needs the back-office password.
5. **Contract change**: none.

## 2026-12-05 - Store and back-office in French

1. **Context**: the villagers of the island and the jury read French; the store and the back-office were in English.
2. **Positions**: translate the code values (aisles, allergen codes, features) everywhere, or keep them in English in the API and translate only what is displayed.
3. **Decision**: every text shown to a villager or to the shop is in French. The values exchanged with the recommendation system stay as in CONTRACT.md; `web/client/src/fr.js` turns aisles, allergens, labels, units and the reasons of the suggestions into French at display time. Prices, given in bells by the catalog, are shown in euros at the rate used for Stripe in test mode (1 bell = 1 euro cent, so 173 bells = 1,73 €). Product names and descriptions come from the catalog and stay as they are. Decided by Lina.
4. **Impact**: no change for the AI team. A new reason wording from the recommendation system appears in English until it is added to `fr.js`.
5. **Contract change**: none.

## 2026-12-05 - Orders, payment, events and back-office

1. **Context**: Paul could not do his part (payment, event collection, back-office, simulator); Lina took it over the day before the defense.
2. **Positions**: payment could depend on everyone having Stripe keys and the Stripe CLI, or work without them. Simulated traffic could feed the recommendation system or stay out of it. Orders could wait for a real database.
3. **Decision**: Stripe Checkout in test mode, with a signed webhook as the only proof of payment; without keys, a test payment page builds the same events and goes through the same handler. Orders and counters are kept in a JSON file until a database exists. Events are batched in the browser, checked and counted by the server, and forwarded with retries. Simulated sessions are marked, shown with a badge and a filter in the back-office, and never sent to the recommendation system. The back-office lives at `/backoffice` with live updates over WebSocket. Decided by Lina.
4. **Impact**: the AI team now receives `order_confirmed`, `added_to_cart`, `recommendation_shown` and `recommendation_clicked`, and stock changes through `POST /v1/stock`. The WebSocket channels are described in `docs/ARCHITECTURE.md` until they enter the contract. Known limits: the back-office has no sign-in yet, and the demo sign-in of the store stays.
5. **Contract change**: none. Section 7 can now list the channels of `docs/ARCHITECTURE.md`.

## 2026-12-03 - First visit, declared preferences and "My data"

1. **Context**: the villager must be able to declare allergies, diets and favourite aisles, adapt the display, and see or erase their data. The AI contract (section 6) already defines `PUT /v1/villagers/{id}/preferences` and `DELETE /v1/villagers/{id}`.
2. **Positions**: the first visit could force a set-up screen before the store, or only invite to it. Erasure could clear the device first and tell the recommendation system later, or ask the recommendation system first.
3. **Decision**: the first visit is an invitation on the home page ("Set up my store"), never a forced screen, and it can be skipped. Preferences are kept on the device and sent to the recommendation system through the web server; if it is down, they stay saved on the device and the villager is told to save again later. Erasure asks the recommendation system first and clears the device only when it succeeded, so a profile is never half erased. Display needs (larger text, larger buttons, fewer suggestions) apply to the whole store. Decided by Lina.
4. **Impact**: the web server checks every value against the contract lists before forwarding. The server member moves the profile from the device to the database with the real sign-in, keeping the same fields. The AI team receives preferences for known and new villagers (an unknown villager is declared with `POST /v1/villagers`).
5. **Contract change**: none. The mock now also answers `PUT /v1/villagers/{id}/preferences`.

## 2026-12-02 - New look of the store

1. **Context**: once built, the store looked too basic to Lina: the font and the layout did not reflect the project. The defense is in a few days, so the look had to be settled now.
2. **Positions**: three directions were compared (editorial serif, elegant boutique, modern grotesque). Lina chose the modern grotesque one and pointed to a specialist fruit retailer's site as the model for the layout.
3. **Decision**: a warm market look: cream background, Bricolage Grotesque with bold condensed titles, black buttons, product cards with a corner ribbon and a drawing on a pastel disc, rows of suggestions next to a big title panel, aisle tiles and a black footer. Details in `docs/DESIGN.md`. It replaces the look of the 2026-11-25 mockups. Decided by Lina.
4. **Impact**: only the Web team's screens change. The catalog has no photos, so products are drawn from their name and aisle. A small `GET /api/aisles` route gives each aisle its number of products. The other members reuse the same components and tokens for their screens.
5. **Contract change**: none.

## 2026-12-02 - Suggestions in the store: fallback, consent and demo sign-in

1. **Context**: the store now shows suggestions. It must keep working when the recommendation system is down, respect the personalization consent, and needs a villager before the real sign-in exists.
2. **Positions**: the store could call the recommendation API directly from the browser, or through the web server. "Popular on the island" could be sent with or without the villager id when the personalization consent is not given.
3. **Decision**: the browser only talks to the web server, which calls the recommendation API with a time limit (`RECO_TIMEOUT_MS`) and answers `available: false` on any failure. Personal rows and events need the personalization consent. "Popular" is sent with the villager id even without that consent, only so that products with an allergen they declared are removed: safety first, nothing else is personalized. Until the sign-in step, a "Demo sign-in" list in the footer picks the villager. Decided by Lina.
4. **Impact**: the AI team's API is never exposed to browsers. The server member replaces the demo sign-in with the real one and keeps the same villager ids.
5. **Contract change**: none.

## 2026-11-27 - Web stack: React, Vite and Express

1. **Context**: step 2 of the Web plan starts the site. The stack had to be chosen before any screen is built.
2. **Positions**: React with Vite, plain HTML and JavaScript, or Next.js. Plain HTML means more hand-written code for the cart and live updates; Next.js is heavier to learn for a short project.
3. **Decision**: React with Vite for the store and the back-office, Node.js with Express for the server, in one `web/` package started by `npm run dev`. The catalog is read once from the provided CSV file and kept in memory. Decided by Lina.
4. **Impact**: the Web team builds components reused across screens. The AI team is not affected: the site will call the recommendation API through the server.
5. **Contract change**: none.

## 2026-11-25 - Look and layout of the store

1. **Context**: the Web team needed mockups of the store and the back-office for the brainstorm with the AI team (bootstrap step C1), before building any screen.
2. **Positions**: two first versions were rejected by Lina: one green and terracotta, one rounded pastel, both judged not professional enough. The AI team has not given its view yet.
3. **Decision**: a professional online grocery layout (search, aisles, rows of product cards), Plus Jakarta Sans, white background, near-black text, violet for suggestions, pastel only behind product images. Seven screens in `docs/mockups/`. Proposed by Lina, to confirm with Loris at the brainstorm.
4. **Impact**: the Web team builds the screens from these mockups from step 2 on. Each suggestion keeps its reason and its "Not now" button, so the AI team must always return a reason.
5. **Contract change**: none.

## 2026-11-25 - Merge of the two feature 1 implementations

1. **Context**: on 24 and 25 November, Lina and Loris both implemented "Popular" and "Usual" in parallel, on two branches, without knowing it. Loris also added "Buy it again" and an evaluation protocol on `main`. The two versions had to become one before the follow-up.
2. **Positions**: Lina's branch had the API, the service (villagers, stock, events, erasure), the corrected allergen filter, the mocks, the tests and the contract. Loris's `main` had the model classes (`fit` / `rank`), the temporal protocol and three "Buy it again" models.
3. **Decision**: keep one implementation of each part. Models, protocol and evaluation scripts come from Loris; API, service, allergen filter, mocks, tests and documents come from Lina. The API now serves Loris's models. Decided by Lina, to be confirmed by Loris.
4. **Impact**: one feature = one branch and one pull request reviewed by the other member, so the same work is not done twice. The numbers of the earlier entries were measured again with the common protocol.
5. **Contract change**: 0.3.0.

## 2026-11-25 - Model and threshold of "Buy it again"

1. **Context**: the classifier must beat the "usual" baseline and know when to stay quiet.
2. **Positions**: logistic regression, random forest and gradient boosting were compared by Loris, with the same features built only from orders placed before the predicted one.
3. **Decision**: gradient boosting (`HistGradientBoostingClassifier`). NDCG@5 0.836 against 0.829 for the baseline, almost as good as the random forest (0.839) but trained 5 times faster (9.6 s against 46.7 s). Suggestions under a probability of 0.7 are not shown: precision of what is shown goes from 0.836 to 0.858, and 2.3 % of the villagers get no suggestion rather than a wrong one.
4. **Impact**: the model is trained when the service starts (about 12 s). A villager whose first orders come after the training gets an explicit error until the next training.
5. **Contract change**: 0.3.0.

## 2026-11-25 - Common evaluation protocol (replaces the provisional one)

1. **Context**: two protocols existed: Lina's (last order of each villager held out) and Loris's (temporal cutoff).
2. **Positions**: the per-villager split evaluates all 1,000 villagers, but popularity is then computed with orders placed after some held-out orders. The temporal cutoff never uses the future, and leaves villagers whose first order comes after the cutoff, usable for cold start.
3. **Decision**: Loris's protocol: training on orders before 1 September 2026, target = the first order of each villager after it, k = 5. 882 known villagers are evaluated, and 52 new villagers are kept for cold start. Still to compare with the official protocol, not found in the provided resources (question asked at the follow-up).
4. **Impact**: `reco/src/evaluation.py` is the only protocol; Lina's `src/evaluate.py` is removed.
5. **Contract change**: none.

## 2026-11-25 - Provided data is committed (replaces "Provided data is not committed")

1. **Context**: Loris committed the three CSV files on `main`, while Lina's branch ignored them.
2. **Positions**: not committing keeps the repository light; committing lets the project run on another machine right after the clone, as the subject requires.
3. **Decision**: the CSV files stay committed in `reco/data/`. They only hold fictitious villagers.
4. **Impact**: no copy step in the installation. Tests still use their small fictitious dataset.
5. **Contract change**: none.

## 2026-11-25 - Recommendation API format

1. **Context**: the Web team needs a stable format to build the store and its mock before the five features are ready.
2. **Positions**: the AI team proposes one route per feature, short lists (5 items by default, 10 at most), a reason on every item, a single error format with a machine code, and an `in_stock` flag. Web team position: to be confirmed at the follow-up.
3. **Decision**: format of CONTRACT.md section 5, proposed by the AI team. Out-of-stock products are removed from "Popular" (nothing to buy) but kept, flagged, in "Your usual products" (the site can offer "Replace with...").
4. **Impact**: the Web team can build on `mocks/reco-mock` now. The AI team adds the other features in the same format.
5. **Contract change**: 0.2.0.

## 2026-11-25 - Empty allergen field means unknown

1. **Context**: 603 of the 896 products have an empty allergen field. The catalog does not tell "no allergen" from "unknown", and the subject requires that an unknown allergen field is never treated as safe.
2. **Positions**: treating empty as "no allergen" keeps more products (all household products have an empty field), but could show a product with an allergen to an allergic villager. Treating empty as "unknown" is safe, but removes these products for villagers who declared an allergy.
3. **Decision**: empty means unknown. For a villager who declared at least one allergen, a product with an unknown field is never recommended. For a villager who declared none, nothing is filtered. Proposed by the AI team. Open question for the Web team: should non-food products (Household, Personal Care) be handled differently?
4. **Impact**: the 137 villagers who declared an allergen get shorter usual lists. Tested in `reco/tests/test_allergens.py`.
5. **Contract change**: 0.2.0 (section 5).

## 2026-11-25 - Definitions of "popular" and "usual" (measured again, see "Merge of the two feature 1 implementations")

1. **Context**: this feature is the baseline every other feature is compared to, so its definition has to be measured.
2. **Positions**: popular by number of purchases, by number of different villagers, or by villagers over the last 30 days; usual by total frequency, by presence in the last 10 orders, or by a frequency weighted by recency.
3. **Decision**: popular = different villagers over the last 30 days. Usual = frequency weighted by recency. With the common protocol, the recency weight is a half-life of 5 orders (NDCG@5 0.829, against 0.809 for plain frequency). The reason shown stays simple: "In 8 of your last 10 orders". Measures in `reco/docs/MODEL_COMPARISON.md`.
4. **Impact**: these two lists are the baseline of "Buy it again" and "Picked for you".
5. **Contract change**: none.

## 2026-11-25 - Provisional evaluation protocol (replaced)

1. **Context**: the subject says the evaluation protocol is detailed in the provided resources, but the resources only contain the three CSV files. The AI team needed a protocol to start measuring.
2. **Positions**: wait for the official protocol, or start with a standard one and align later.
3. **Decision**: provisional protocol: the last order of each villager is held out, everything before it is used for training, k = 5, metrics Precision@5, Recall@5, NDCG@5, hit rate and catalog coverage. Question asked to the pedagogical team at the follow-up. Decided by the AI team.
4. **Impact**: all results will be measured again if the official protocol differs. The code is in `reco/src/evaluate.py`, so only the split function would change.
5. **Contract change**: none.

## 2026-11-25 - Provided data is not committed (replaced)

1. **Context**: the purchase history is about 15 MB, and the continuous integration must run without it.
2. **Positions**: commit the CSV files, or copy them on each machine.
3. **Decision**: the CSV files are copied into `reco/data/` on each machine (ignored by Git). Tests use a small fictitious dataset (`reco/tests/conftest.py`), so the continuous integration does not need the real data.
4. **Impact**: one more installation step, documented in the README.
5. **Contract change**: none.
