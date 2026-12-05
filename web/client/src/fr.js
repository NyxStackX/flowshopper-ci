// French wording of the values that come from the catalog and the recommendation system.
// The values themselves (aisle names, allergen codes...) stay in English in the API and the
// URLs, as in CONTRACT.md; only what is shown to the villager is translated here.

export const AISLE_NAMES = {
  Bakery: 'Boulangerie',
  'Dairy & Eggs': 'Crèmerie et œufs',
  'Fruits & Vegetables': 'Fruits et légumes',
  'Meat & Fish': 'Viandes et poissons',
  Frozen: 'Surgelés',
  Pantry: 'Épicerie',
  'Snacks & Sweets': 'Biscuits et confiseries',
  'Water & Soft Drinks': 'Eaux et sodas',
  'Juices & Smoothies': 'Jus et smoothies',
  Cleaning: 'Entretien',
  'Paper & Kitchen': 'Papier et cuisine',
  'Hair & Body': 'Cheveux et corps',
  'Oral Care': 'Hygiène bucco-dentaire',
  Hygiene: 'Hygiène',
  Baby: 'Bébé',
  Pet: 'Animalerie',
};

export const aisleName = (aisle) => AISLE_NAMES[aisle] || aisle;

export const ALLERGEN_NAMES = {
  celery: 'Céleri', crustaceans: 'Crustacés', eggs: 'Œufs', fish: 'Poisson', gluten: 'Gluten',
  milk: 'Lait', molluscs: 'Mollusques', mustard: 'Moutarde', nuts: 'Fruits à coque', peanuts: 'Arachides',
  sesame: 'Sésame', soy: 'Soja', sulphites: 'Sulfites',
};

export const allergenName = (code) => ALLERGEN_NAMES[code] || code;

export const DIET_NAMES = { vegetarian: 'Végétarien', vegan: 'Végan', gluten_free: 'Sans gluten' };

export const LABEL_NAMES = {
  organic: 'Bio', vegan: 'Végan', vegetarian: 'Végétarien', gluten_free: 'Sans gluten',
  lactose_free: 'Sans lactose', sugar_free: 'Sans sucre', fragrance_free: 'Sans parfum', ecolabel: 'Écolabel',
};

export const labelName = (code) => LABEL_NAMES[code] || code;

const BASES = { 'per kg': 'le kg', 'per L': 'le litre', 'per piece': "l'unité" };
export const basisName = (basis) => BASES[basis] || basis;

// The catalog gives prices in bells (price_bells). They are shown in euros, at the rate
// used for Stripe in test mode: 1 bell = 1 euro cent, so 173 bells = 1,73 €.
const EUROS = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function price(amountInBells) {
  return `${EUROS.format(amountInBells / 100)}\u00a0€`;
}

export function items(count) {
  return `${count} ${count > 1 ? 'articles' : 'article'}`;
}

export function products(count) {
  return `${count} ${count > 1 ? 'produits' : 'produit'}`;
}

// Reasons written by the recommendation system (CONTRACT.md, section 5), in French.
// An unknown wording is shown as it came.
const REASONS = [
  [/^Bought by (\d+) villagers? this month$/, (n) => `Acheté par ${n} villageois ce mois-ci`],
  [/^In (\d+) of your last (\d+) orders$/, (n, total) => `Dans ${n} de vos ${total} dernières commandes`],
  [/^You bought it in (\d+) of your last (\d+) orders$/, (n, total) => `Acheté dans ${n} de vos ${total} dernières commandes`],
  [/^You bought it (\d+) times before$/, (n) => `Déjà acheté ${n} fois`],
  [/^You buy it about every (\d+) orders, and your last one was (\d+) orders ago$/,
    (every, ago) => `Acheté environ toutes les ${every} commandes, la dernière fois il y a ${ago} commandes`],
];

export function reasonFr(reason) {
  if (!reason) return reason;
  for (const [pattern, write] of REASONS) {
    const match = reason.match(pattern);
    if (match) return write(...match.slice(1));
  }
  return reason;
}
