# TESTING.md

## 1. Strategy

Each part of the project is tested where it lives, and every push runs all the tests.

- **Store (`web/`)**: unit tests for the server and the React screens, end-to-end tests in a real browser, and accessibility checks during those end-to-end tests.
- **Recommendation system (`reco/`)**: Python tests owned by the AI team, run by the same CI.

Two rules guide what is tested first:

1. Everything the villager can rely on: search, cart, allergen warnings, consents, erasure of their data.
2. Everything that must keep working when another part is down: the store without the recommendation system.

## 2. Unit tests

Tool: Vitest, with Testing Library and jsdom for the screens, and supertest for the web server.

```
web/tests/unit/server/catalog.test.js     reading the catalog CSV, unknown allergens kept as null
web/tests/unit/server/app.test.js         store API: products, search, aisles, suggestions, events,
                                          preferences and erasure, with checks on every value
web/tests/unit/server/auth.test.js        sign-in, account creation, password change, guessing limit,
                                          access rules of every personal route and live channel
web/tests/unit/server/checkout.test.js    orders, simulated and Stripe payment, signed webhooks, duplicates,
                                          event collection with retries, back-office figures, live updates
web/tests/unit/server/reco.test.js        client of the recommendation API: answers, 422, errors,
                                          time limit, preferences, erasure
web/tests/unit/client/store.test.jsx      product card, home, cart, search, product page warnings
web/tests/unit/client/app.test.jsx        navigation, header cart count, consents, sign-in, account creation
web/tests/unit/client/preferences.test.jsx first visit, account, display needs, My data
web/tests/unit/client/checkout.test.jsx    payment, order page, back-office and its sign-in, event queue
```

The recommendation system is replaced by a fake in these tests, so each case (answer, empty answer, error, no answer) is checked on purpose.

## 3. End-to-end tests

Tool: Playwright with Chromium. The real web server is started against the recommendation mock (`mocks/reco-mock`), and a second one against no recommendation system at all.

Three Playwright projects:

- **desktop**: a large screen, with the mock, runs every journey below;
- **phone**: a Pixel 7 screen, with the mock, runs the same journeys plus the phone header;
- **without-reco**: the recommendation system unreachable, runs journey 7 to prove the fallback.

Journeys covered:

1. Browse an aisle, search a product, open its page, add it to the cart, change the quantity.
2. Popular products without consent, personal rows only after consent, "Not now" hides a suggestion.
3. "Redo my usual cart" fills the cart and asks the villager to check it.
4. First visit: declare an allergy, then see the warning on a product that contains it.
5. Larger text and larger buttons applied to the whole store.
6. "My data": save a preference, see it, erase everything after a confirmation.
7. Without the recommendation system: suggestion rows disappear, one message is shown, the rest works.
8. A visitor fills a cart signed out, signs in to pay, pays on the test payment page, and sees the order confirmed live.
9. A declined card keeps the cart.
10. The back-office asks for its password, then shows a new order from another browser without reloading.

## 4. Accessibility checks

axe-core runs inside the end-to-end tests on the home page (with suggestions), an aisle, a product page, the cart, the sign-in page, the test payment page, the order page, the first visit, the account, "My data", the back-office sign-in and its four views, on desktop and phone screens. Rules checked: WCAG 2.0, 2.1 and 2.2, levels A and AA. A single violation fails the test.

Manual checks are described in `docs/ACCESSIBILITY.md`.

## 5. Coverage

Threshold: at least 60 % of lines, statements, functions and branches, set in `web/vitest.config.js`. Below it, `npm run test:unit` fails, and so does the CI.

Current coverage of the web part (unit tests only):

```
Lines        91.1 %
Statements   88.4 %
Functions    87.9 %
Branches     77.5 %
```

The HTML report is written to `web/coverage/` and kept as a CI artifact for 7 days.

## 6. Continuous integration

The project repository belongs to the Epitech organization, where GitHub Actions cannot run. The same branches are therefore also pushed to a personal mirror, `NyxStackX/flowshopper-ci`, where the workflow `.github/workflows/ci.yml` runs on every push and every pull request.

Two jobs:

- **web**: `npm ci`, unit tests with the coverage threshold, Playwright install, end-to-end and accessibility tests, then the coverage and Playwright reports uploaded as artifacts.
- **reco**: Python 3.11, `pip install`, `pytest`.

`main` on the mirror is protected:

- changes only through a pull request;
- the checks `web` and `reco` must pass before merging;
- no bypass, administrators included.

### Proof that a red check blocks the merge

1. The branch `demo/ci-blocks-merge` adds a test that fails on purpose (`web/tests/unit/server/ci-demo.test.js`).
2. Pull request #2 on the mirror proposes it for `main`: https://github.com/NyxStackX/flowshopper-ci/pull/2
3. The `web` job fails on that test. GitHub shows "Some checks were not successful", marks both `CI / web` checks as "Required", and keeps the "Merge pull request" button disabled.
4. Pull request #1 (`feat/web-ci`), with the same workflow and no failing test, has every check green and can be merged: https://github.com/NyxStackX/flowshopper-ci/pull/1

Screenshots of both merge boxes: `docs/ci/pr2-merge-blocked.png` and `docs/ci/pr1-checks-passed.png`. Pull request #2 is never merged.

## 7. Manual checks

Before a demo or a merge, on the running store:

1. Start the mock and the store, open the home page, turn on personal suggestions.
2. Hide a suggestion with "Not now": it disappears at once, and the next ones move up.
3. Stop the mock: suggestions disappear, the message appears, search and cart still work.
4. Declare an allergen, open a product that contains it: the warning and "Replace with" appear.
5. Use the store with the keyboard only (Tab, Enter, Space), then with VoiceOver (see `docs/ACCESSIBILITY.md`).
6. Check the phone layout in the browser's device mode.

## 8. Running the tests

Store, from `web/`:

```bash
npm install
npm run test:unit        # unit tests with coverage
npm run test:e2e         # builds the store, then end-to-end and accessibility tests
npm test                 # both
```

The first end-to-end run needs the browser:

```bash
npx playwright install chromium
```

Recommendation system, from `reco/`:

```bash
source .venv/bin/activate
pytest
```
