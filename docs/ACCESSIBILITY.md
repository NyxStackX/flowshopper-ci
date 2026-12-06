# ACCESSIBILITY.md

## 1. Reference

WCAG 2.2, level AA, for the store. The back-office follows the same rules (section 5).

Profiles kept in mind for every screen:

- **Low vision**: larger text, strong contrast, nothing that relies on colour alone.
- **Motor difficulties or a touch screen**: large targets, everything usable with the keyboard.
- **Screen reader users**: every control has a name, every change is announced.
- **Little time or attention**: short words, one main action per block, suggestions that always say why.

## 2. Conventions applied

Structure and navigation:

- One `h1` per page, then `h2` per block. Pages use the landmarks header, nav (account, aisles, breadcrumb, footer), main and footer.
- "Skip to content" is the first link of every page.
- The aisle menu scrolls sideways on phones but keeps every aisle in the page order.

Names and announcements:

- Icon buttons carry a full name: "Add Croissants pack of 4 to cart", "Not now: hide ... from suggestions", "Search".
- The cart link reads "Cart 2 items" on every screen; on phones the words are visually hidden, not removed.
- Results, saved preferences and erasure use `role="status"`; allergen warnings use `role="alert"`.
- Product drawings are decorative (`aria-hidden`): the name is always written next to them.

Contrast and colour:

- Text and controls reach the AA contrast ratios, checked by axe-core on every tested page.
- An allergen warning is a sentence ("Contains milk, an allergen you declared"), not only a colour. "Sold out" and "Out of stock" are written in full.

Keyboard and targets:

- Every action works with Tab, Enter and Space. The focus ring is a 3 px violet outline, never removed.
- Buttons, links and switches are at least 44 px high; "Larger buttons" raises them to 56 px.
- The checkboxes of the allergen and aisle choices stay real checkboxes, styled as chips, so they keep their keyboard and screen reader behaviour.

Forms:

- Every field has a label. Groups of choices use `fieldset` and `legend`. Consents and display options are switches (`role="switch"`).
- Erasing data needs a second, explicit button ("Yes, erase everything"), with a "Cancel".

Adapting the display (account and first visit):

- **Larger text**: the whole store scales to 118 %.
- **Larger buttons**: bigger buttons, switches and steppers.
- **Fewer suggestions**: three products per row instead of six.
- Animations stop when the system asks for reduced motion.

## 3. Screen reader tests

Planned with VoiceOver on macOS and Safari, on the running store with the mock. Each journey is done without looking at the screen.

1. Home: find the search, search "milk", open the first product.
2. Product page: hear the allergen warning after declaring milk, add the product to the cart.
3. Cart: change a quantity, hear the new total, remove a line.
4. Suggestions: hear the reason of a suggestion, hide it with "Not now".
5. First visit: declare an allergen and a diet, start shopping.
6. My data: erase the data, hear the confirmation.

Result: not run yet. Each journey gets its result and any problem found here once it is done.

## 4. Automated checks

axe-core (through `@axe-core/playwright`) runs during the end-to-end tests, with the rules WCAG 2.0, 2.1 and 2.2, levels A and AA. A single violation fails the test, and so the CI.

Pages checked, on a desktop screen and a Pixel 7 screen:

- home page, with suggestions;
- an aisle;
- a product page;
- the cart;
- the first visit;
- the account;
- "My data".

How to run them: see `docs/TESTING.md`, section 8.

## 5. Back-office

To be written with the back-office (server member): charts with an equivalent table, and live updates announced politely (`aria-live="polite"`), never stealing the focus.

## 6. Known limits

- axe-core finds about a third of accessibility problems; the screen reader journeys above cover the rest.
- Product pictures are drawings chosen from the product name. They carry no information that is not also written.
- The sign-in uses a villager id rather than an e-mail address, as the provided data has no e-mail; the id is shown in full when an account is created.
