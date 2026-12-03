# DECISIONS.md

Newest first. One entry per decision, with this structure:

## YYYY-MM-DD — Title
1. **Context**: what had to be decided, and why then.
2. **Positions**: what each team wanted, disagreements included.
3. **Decision**: what was decided, and by whom.
4. **Impact**: on each team's work and on the planning.
5. **Contract change**: none, or the new contract version.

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
