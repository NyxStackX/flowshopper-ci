# PRIVACY.md

## 1. Data register

Each piece of personal data, why it is kept, on what basis, where, for how long and who sees it.

**Account** (villager id, password hash and salt)
- Purpose: sign the villager in.
- Basis: needed to provide the store (contract).
- Storage: server data file (`DATA_FILE`), password hashed with scrypt; never the password itself.
- Retention: as long as the account exists.
- Access: the server only; nobody can read a password.

**Session cookie** (`fs_session`: villager id, role, expiry)
- Purpose: keep the villager signed in.
- Basis: strictly necessary, no consent needed.
- Storage: the villager's browser, httpOnly, signed by the server.
- Retention: 7 days, or until "Se déconnecter".
- Access: the server only (not readable by the page's scripts).

**Declared preferences** (allergens, diets, favourite aisles)
- Purpose: warn about allergens, filter suggestions, order the aisles.
- Basis: the villager's choice to declare them; allergens are health data, declared explicitly and never inferred.
- Storage: the villager's browser, the server data file, the recommendation system.
- Retention: until changed or erased from "Mes données".
- Access: the villager; the back-office sees counts only.

**Consents and display needs**
- Purpose: respect the villager's choices.
- Basis: the villager's choice.
- Storage: the villager's browser.
- Retention: until changed or erased.
- Access: the villager.

**Cart**
- Purpose: prepare the order.
- Basis: needed to provide the store.
- Storage: the villager's browser (a guest cart while signed out).
- Retention: until ordered, emptied or erased.
- Access: the villager.

**Orders** (villager id, products, quantities, total, status, payment reference)
- Purpose: sell, deliver, keep the accounts.
- Basis: contract and the shop's legal duty to keep sales records.
- Storage: server data file; the payment itself at Stripe (test mode).
- Retention: kept after an erasure, as accounting records.
- Access: the villager for their own orders; the staff in the back-office.

**Suggestion events** (shown, opened, hidden, added to cart)
- Purpose: improve the villager's suggestions and measure them.
- Basis: the "Suggestions personnelles" consent.
- Storage: server data file (last 5,000) and the recommendation system.
- Retention: until erased from "Mes données".
- Access: the recommendation system; the back-office sees counts only.

**Site events** (page viewed, number of search results)
- Purpose: know which parts of the store are used.
- Basis: the "Aider à améliorer la boutique" consent.
- Storage: server data file, without any villager id.
- Retention: the last 5,000 events.
- Access: the back-office, as counts.

## 2. Minimization

- An account asks for nothing but a password: no name, no e-mail, no address.
- Only what the villager declares is kept; the store never infers a diet, an allergy or a habit.
- Search words are never recorded, only the number of results.
- Site events carry no villager id, and product or order ids in page paths are replaced by `:id`.
- The back-office shows counts, never one villager's preferences.
- Simulated traffic never reaches the recommendation models.

## 3. Consents

Two separate consents, both off until the villager turns them on, on the first visit or in the account:

- **Suggestions personnelles**: the store asks for the personal rows ("N'oubliez pas", "Vos produits habituels", "Refaire mon panier habituel") and sends suggestion events only with this consent. Orders are sent to the recommendation system as history only with it.
- **Aider à améliorer la boutique**: counts which pages and features are used, never what is bought.

Orders, search and aisles work the same with both consents off. "Populaires sur l'île" is shown to everyone; signed out, it is the same list for everyone.

## 4. Pseudonymization and roles

- Villagers are known by a pseudonymous id (`V-0003`), never by name. The recommendation system receives this id and nothing else about the person.
- Passwords are hashed with scrypt and a random salt; the session cookie is signed with HMAC-SHA256 (`SESSION_SECRET`) and httpOnly.
- **Villager**: sees and changes only their own profile, cart, orders and suggestions. The server refuses another villager's id on every route (orders, preferences, erasure, suggestions, events, live channels).
- **Staff**: opens the back-office with `BACKOFFICE_PASSWORD` and sees counts and orders; staff cannot sign in as a villager.
- **Simulator**: uses the staff session; its traffic is marked and kept away from the models.
- Repeated wrong passwords are slowed down: after 8 failures in a minute, sign-in waits.

## 5. Villagers' rights

The "Mes données" page (`/account/data`) covers the store side:

- **Access**: it lists, in plain words, what is kept on the device (preferences, consents, cart) and what the recommendation system keeps (declared preferences, past orders, suggestion events with consent).
- **Portability**: "Télécharger mes données" saves the same information as a JSON file.
- **Rectification**: every preference can be changed in the account at any time, and so can the password.
- **Erasure**: "Effacer mes données", after a confirmation, erases the villager in the recommendation system (`DELETE /v1/villagers/<id>`), then the store's copy of their preferences and events, then the profile and cart on the device. If the recommendation system cannot be reached, nothing is erased and the villager is told to retry.
- **Withdrawing consent**: each consent switch can be turned off at any time; nothing more is sent from that moment.

## 6. Data shared with third parties

- **Recommendation system** (the AI team's service, same project): villager id, declared preferences, suggestion events and order history, with consent as described above.
- **Stripe** (payment, test mode only): the order lines and total, through Stripe Checkout. The card is typed on Stripe's page; the store never sees it.
- Nothing else leaves the store: fonts and icons are served by the store itself, with no analytics or advertising service.

## 7. GDPR compliance

- **Lawfulness**: the store runs on the contract with the villager; personal suggestions and site statistics run on consent, off by default and separate.
- **Health data**: allergens and diets are only stored when the villager declares them, for a purpose they see (warnings and filtering), and can be erased at any time.
- **Rights**: access, portability, rectification, erasure and withdrawal of consent are available to the villager without asking anyone (section 5).
- **Security**: hashed passwords, signed httpOnly cookies, access checked on the server for every route, Stripe in test mode with signed webhooks.
- **Privacy by default**: both consents off, no tracking without consent, counts only in the back-office.

## 8. Known limits

- Server data is kept in one JSON file (`DATA_FILE`), not yet in a database with backups and encryption at rest.
- Orders stay after an erasure, as accounting records; they keep the pseudonymous villager id.
- The demo password opens the provided villagers' accounts until each chooses their own; it is for the demonstration and can be turned off (`DEMO_PASSWORD=`).
- The store has no "delete my account" button yet: erasure removes the data, the account (id and password hash) remains.
- No retention job yet deletes old orders or events automatically.
