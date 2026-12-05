# TESTING.md

## 1. Strategy
Unit tests cover CSV parsing, allergen filtering, carts, payment idempotency and event rules. Smoke end-to-end tests start both HTTP servers and verify the site, back-office and health endpoint.

## 2. Unit tests
Run `cd web && npm run test:unit`. The suite uses Node's built-in `node:test` and needs no external package.

## 3. End-to-end tests
Run `cd web && npm run test:e2e`. The smoke test uses real HTTP requests against ephemeral ports.

## 4. Accessibility checks
The pages use semantic headings, labels, focus styles, keyboard-friendly controls, tables for data and live status regions. Before defense, run a manual VoiceOver journey on a real phone-sized viewport and the back-office.

## 5. Coverage
The project target is at least 60 %. The current CI executes tests and should be extended with a coverage reporter when the team chooses one; no generated coverage output is committed.

## 6. Continuous integration
`.github/workflows/ci.yml` runs the web unit/e2e suites and the existing Python recommendation tests on every push and pull request.

## 7. Manual checks
1. Sign in as `V-0003/demo`.
2. Set an allergen and verify unsafe products disappear.
3. Add a product, checkout and confirm the test payment.
4. Open the back-office as `nook-admin/nook` and verify all four views.
5. Open two browser windows and observe a live update after a cart or order change.

## 8. Running the tests
```bash
cd web
npm run test:unit
npm run test:e2e
```
