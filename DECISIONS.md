# DECISIONS.md

Newest first. One entry per decision, with this structure:

## YYYY-MM-DD — Title
1. **Context**: what had to be decided, and why then.
2. **Positions**: what each team wanted, disagreements included.
3. **Decision**: what was decided, and by whom.
4. **Impact**: on each team's work and on the planning.
5. **Contract change**: none, or the new contract version.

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
