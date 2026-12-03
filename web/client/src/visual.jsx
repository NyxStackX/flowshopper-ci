// The catalog has no photos: each product is drawn as an icon on a pastel disc.
// The icon comes from a word in the product name, or else from its aisle.
import {
  AppleLogo, ArrowRight, Avocado, Baby, BabyCarriage, Basket, BeerBottle, Bone, Bread, Broom, Cake, Carrot, Cat, CheckCircle, Cheese, Cherries, ClockCounterClockwise, Coffee, Cookie, DownloadSimple, CookingPot, Cow, Dog, Drop, Egg, FirstAidKit, Fish, Grains, Hamburger, HandHeart, HandSoap, Heart, IceCream, Info, Jar, Leaf, Lightning, MagnifyingGlass, Minus, OrangeSlice, PawPrint, Pepper, PintGlass, Pizza, Plus, Popcorn, ShieldCheck, ShoppingCartSimple, Shower, Shrimp, Snowflake, Sparkle, SprayBottle, Storefront, Sun, ToiletPaper, Tooth, Trash, Truck, User, Warning, Wine, X,
} from '@phosphor-icons/react';

const ICONS = {
  AppleLogo, ArrowRight, Avocado, Baby, BabyCarriage, Basket, BeerBottle, Bone, Bread, Broom, Cake, Carrot, Cat, CheckCircle, Cheese, Cherries, ClockCounterClockwise, Coffee, Cookie, DownloadSimple, CookingPot, Cow, Dog, Drop, Egg, FirstAidKit, Fish, Grains, Hamburger, HandHeart, HandSoap, Heart, IceCream, Info, Jar, Leaf, Lightning, MagnifyingGlass, Minus, OrangeSlice, PawPrint, Pepper, PintGlass, Pizza, Plus, Popcorn, ShieldCheck, ShoppingCartSimple, Shower, Shrimp, Snowflake, Sparkle, SprayBottle, Storefront, Sun, ToiletPaper, Tooth, Trash, Truck, User, Warning, Wine, X,
};

export const AISLE_STYLE = {
  Bakery: { icon: 'Bread', tint: 'peach' },
  'Dairy & Eggs': { icon: 'Cheese', tint: 'butter' },
  'Fruits & Vegetables': { icon: 'Carrot', tint: 'mint' },
  'Meat & Fish': { icon: 'Fish', tint: 'rose' },
  Frozen: { icon: 'Snowflake', tint: 'sky' },
  Pantry: { icon: 'Jar', tint: 'peach' },
  'Snacks & Sweets': { icon: 'Cookie', tint: 'rose' },
  'Water & Soft Drinks': { icon: 'Drop', tint: 'sky' },
  'Juices & Smoothies': { icon: 'OrangeSlice', tint: 'butter' },
  Cleaning: { icon: 'SprayBottle', tint: 'mint' },
  'Paper & Kitchen': { icon: 'ToiletPaper', tint: 'lilac' },
  'Hair & Body': { icon: 'Shower', tint: 'lilac' },
  'Oral Care': { icon: 'Tooth', tint: 'sky' },
  Hygiene: { icon: 'HandSoap', tint: 'rose' },
  Baby: { icon: 'BabyCarriage', tint: 'butter' },
  Pet: { icon: 'PawPrint', tint: 'mint' },
};

// First matching word wins, so the more specific words come first.
const WORDS = [
  [/ice cream|sorbet/, 'IceCream'], [/pizza/, 'Pizza'], [/burger/, 'Hamburger'],
  [/egg/, 'Egg'], [/cheese|brie|cheddar|emmental|camembert|mozzarella|feta|parmesan|gouda/, 'Cheese'],
  [/custard|dessert|pudding|mousse/, 'Cake'], [/milk|drink|cream|yogurt|yoghurt|butter/, 'Drop'],
  [/croissant|brioche|baguette|bread|loaf|bun|pita|tortilla|rusk|bagel|muffin/, 'Bread'],
  [/cake|pastry|\btarts?\b|\bpies?\b/, 'Cake'],
  [/salmon|cod|tuna|fish|mackerel|sardine/, 'Fish'], [/shrimp|prawn/, 'Shrimp'],
  [/chicken|turkey/, 'Bone'], [/beef|pork|ham|bacon|sausage|steak/, 'Cow'],
  [/avocado/, 'Avocado'], [/pepper|chili|paprika/, 'Pepper'], [/carrot|potato|onion|leek|courgette|zucchini/, 'Carrot'],
  [/cherry|cherries|strawberr|raspberr|blueberr|berry|berries/, 'Cherries'],
  [/orange|lemon|lime|grapefruit|mandarin|clementine|citrus/, 'OrangeSlice'],
  [/apple|pear|banana|mango|peach|plum|kiwi|grape|melon/, 'AppleLogo'],
  [/lettuce|salad|spinach|basil|herb|mint|tea/, 'Leaf'],
  [/coffee|espresso/, 'Coffee'], [/wine/, 'Wine'], [/beer/, 'BeerBottle'], [/cola|soda|lemonade|tonic/, 'PintGlass'],
  [/water/, 'Drop'], [/juice|smoothie/, 'OrangeSlice'],
  [/rice|pasta|flour|oat|cereal|muesli|lentil|bean|quinoa|couscous/, 'Grains'],
  [/popcorn/, 'Popcorn'], [/chocolate|biscuit|cookie|shortbread|candy|licorice|gum/, 'Cookie'],
  [/soup|stew|sauce|canned/, 'CookingPot'],
  [/diaper/, 'Baby'], [/dog/, 'Dog'], [/cat\b|cat /, 'Cat'],
  [/toothbrush|toothpaste|dental|mouthwash/, 'Tooth'], [/shampoo|conditioner|shower|body wash/, 'Shower'],
  [/sunscreen/, 'Sun'], [/soap|sanitizer/, 'HandSoap'], [/cotton|tampon|sanitary|plaster/, 'FirstAidKit'],
  [/toilet|tissue|paper|towel/, 'ToiletPaper'], [/battery|batteries/, 'Lightning'],
  [/sponge|glove|broom|mop|cloth/, 'Broom'], [/detergent|laundry|bleach|spray|cleaner|descaler|dishwasher/, 'SprayBottle'],
];

export function productLook(product) {
  const aisle = AISLE_STYLE[product.subcategory] || { icon: 'Basket', tint: 'peach' };
  const name = product.name.toLowerCase();
  const match = WORDS.find(([pattern]) => pattern.test(name));
  return { icon: match ? match[1] : aisle.icon, tint: aisle.tint };
}

export function Icon({ name, size = 22, weight = 'regular', ...rest }) {
  const Component = ICONS[name] || Basket;
  return <Component size={size} weight={weight} aria-hidden="true" focusable="false" {...rest} />;
}

// The drawn "photo" of a product: a pastel disc with a duotone icon.
export function ProductArt({ product, size = 'card' }) {
  const look = productLook(product);
  return (
    <div className={`art art--${look.tint} art--${size}`} aria-hidden="true">
      <span className="art__disc" />
      <Icon name={look.icon} weight="duotone" size={{ large: 170, card: 78, thumb: 30 }[size] || 78} className="art__icon" />
    </div>
  );
}

export function AisleArt({ aisle }) {
  const style = AISLE_STYLE[aisle] || { icon: 'Basket', tint: 'peach' };
  return (
    <span className={`aisle-art art--${style.tint}`} aria-hidden="true">
      <Icon name={style.icon} weight="duotone" size={38} className="art__icon" />
    </span>
  );
}

// The ribbon in the corner of a card, from the product's labels.
export function ribbonFor(product) {
  if (!product.in_stock) return 'Sold out';
  if (product.labels?.includes('organic')) return 'Organic';
  if (product.labels?.includes('vegan')) return 'Vegan';
  return null;
}

export const LABEL_NAMES = {
  gluten_free: 'Gluten-free', vegan: 'Vegan', organic: 'Organic', vegetarian: 'Vegetarian',
  ecolabel: 'Ecolabel', fragrance_free: 'Fragrance-free', lactose_free: 'Lactose-free', sugar_free: 'Sugar-free',
};
