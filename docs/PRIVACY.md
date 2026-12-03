# PRIVACY.md

## 1. Data register
| Data | Purpose | Legal basis | Storage | Retention | Access |
|------|---------|-------------|---------|-----------|--------|
| TODO | TODO | TODO | TODO | TODO | TODO |

## 2. Minimization
TODO

## 3. Consents

Two separate consents, both off until the villager turns them on, on the first visit or in the account:

- **Personal suggestions**: the store asks for personal rows ("Don't forget", "Your usual products", "Redo my usual cart") and sends suggestion events only with this consent.
- **Help improve the store**: counts which features are used, never what is bought.

Orders, search and aisles work the same with both consents off. "Popular on the island" is shown to everyone.

## 4. Pseudonymization and roles
TODO

## 5. Villagers' rights

The "My data" page (`/account/data`) covers the store side:

- **Access**: it lists, in plain words, what is kept on the device (preferences, consents, cart) and what the recommendation system keeps (declared preferences, past orders, suggestion events with consent).
- **Portability**: "Download my data" saves the same information as a JSON file.
- **Rectification**: every preference can be changed in the account at any time.
- **Erasure**: "Erase my data", after a confirmation, erases the villager in the recommendation system (`DELETE /v1/villagers/<id>`), then the profile and cart on the device. If the recommendation system cannot be reached, nothing is erased and the villager is told to retry.

Only what the villager declares is kept: the store never infers a diet or an allergy.

## 6. Data shared with third parties
TODO

## 7. GDPR compliance
TODO

## 8. Known limits
TODO
