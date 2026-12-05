# PRIVACY.md

## 1. Data register
| Data | Purpose | Legal basis | Storage | Retention | Access |
|------|---------|-------------|---------|-----------|--------|
| Fictitious account ID and password | Sign-in and cart ownership | Contract/demo operation | Runtime state | Project duration | Account owner, authorized team |
| Declared diets/allergens/preferences | Safe and personalized recommendations | Explicit consent for personalization | Runtime state and recommendation API | Until erased | Account owner, recommendation role |
| Cart, order and payment identifiers | Fulfill an order | Contract | Runtime state, test provider identifier | Project duration | Account owner, store role |
| Browsing and recommendation events | Product analytics and model feedback | Separate analytics/personalization consent | Runtime state | Project duration | Pseudonymized back-office roles |

## 2. Minimization
Only declared preferences are collected. The system never infers health, disability or diet. No real personal data is used; the supplied accounts are fictional.

## 3. Consents
Personalization and analytics are separate booleans. Events are rejected before collection when the matching consent is absent. Order processing does not depend on either consent; its legal basis is documented as contract/demo operation.

## 4. Pseudonymization and roles
Back-office records display a stable SHA-256-derived `villager-XXXXXXXXXX` reference. Admins and analysts can view aggregate data; the detailed villager view is still pseudonymized and only exposes the data needed by the recommendation system.

## 5. Villagers' rights
The server exposes `GET /api/me/data` for access/export and `DELETE /api/me` for erasure. Erasure removes the account, cart, events and orders together. A visual “My data” page can consume these endpoints; the current back-office implementation remains read-only and does not claim to be a complete production rights portal.

## 6. Data shared with third parties
Only a test payment identifier is shared with the payment provider. When enabled, the recommendation API receives the matching pseudonymous user ID, stated choices and purchase history needed to compute suggestions. No external AI service is used.

## 7. GDPR compliance
The design follows purpose limitation, minimization, consent separation, pseudonymization, access control, retention limitation and rights. A real store would still require a formal register, deletion jobs, encrypted secrets and legal review.

## 8. Known limits
This is a local school project with fictitious accounts. Its simple demo sign-in is not production authentication.
