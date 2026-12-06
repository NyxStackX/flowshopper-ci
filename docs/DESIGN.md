# Store design

The look of the store, so that every new screen stays consistent. It replaces the look of the first mockups in `docs/mockups/` (layout ideas still apply).

## Mood

A warm local market: cream background, bold condensed titles, products drawn on pastel discs, black buttons. Inspired by the layout of specialist grocery sites, without copying any of them.

## Font

Bricolage Grotesque (variable), installed with `@fontsource-variable/bricolage-grotesque`, so the store loads no font from the internet.

- Big titles: weight 800, width 75 to 80 % (`font-stretch`), tight line height, often in capitals.
- Body text: weight 400 to 600, normal width.

## Colours

```
--ink          #211D26   text, buttons, ribbons, footer
--ink-soft     #3A3440   secondary text
--muted        #5E5866   captions, unit prices
--cream        #FFF8F1   page background
--cream-deep   #FCECDC   hero background
--card         #FFFDFA   cards
--line         #EFE0D0   borders
--butter       #F6F0B5   text on black buttons, announcement bar
--orange       #F29A55   cart counter, icon rings
--violet       #5B2FD6   focus ring, suggestion reasons
```

Pastel tints, each with a disc colour and a darker icon colour of the same family:

```
peach    #FFDDBE / #A8501A
butter   #F5EB9A / #6E5F07
mint     #C9EDD6 / #1C6B42
lilac    #DED3FF / #4B24B8
rose     #FAD0E0 / #9C2257
sky      #CFE3FF / #1F4E9A
```

## Product pictures

The catalog has no photos. Each product is drawn as a duotone icon (Phosphor Icons) on a pastel disc, in `web/client/src/visual.jsx`:

1. A word of the product name picks the icon (croissant, cheese, apple, shampoo...).
2. Without a match, the aisle gives the icon.
3. The aisle always gives the tint, so an aisle keeps one colour everywhere.

All drawings are decorative (`aria-hidden`): the product name is always written next to them.

## Components

- **Announcement bar**: three short promises on a butter band.
- **Header**: logo, round search field, Account, Cart with an orange counter, then the aisles.
- **Showcase**: a title panel in capitals with a "Browse the store" button, next to the product cards. Used for every row of suggestions.
- **Product card**: corner ribbon (Organic, Vegan or Sold out), "Not now" button for suggestions, drawing, brand, name, reason, unit price, price, up to two labels, black basket button.
- **Aisle tile**: pastel disc, aisle name, number of products.
- **Footer**: black, with links to the store, the villager's data and the back-office.

## Accessibility checks kept

- Every text on its background reaches WCAG AA contrast, checked by axe-core in the end-to-end tests.
- Buttons and links are at least 44 px high.
- The cart link keeps its full name ("Cart 2 items") on phones, where the words are visually hidden.
- Animations stop when the system asks for reduced motion.
