"""Safety filter applied to every recommendation, whatever its score.

- A product containing an allergen the villager declared is never recommended.
- An unknown allergen field is never treated as safe: when the villager declared
  at least one allergen, a product whose allergen field is empty is excluded.
- Declared diets are respected on edible products, based on the catalog labels.

Only what the villager declared is used. Nothing is inferred from purchases.
"""
from src.data import parse_allergens, split_list

EDIBLE_CATEGORIES = {"Food", "Beverages", "Baby"}

# Diet -> labels accepted as proof that an edible product fits it.
DIET_LABELS = {
    "vegan": {"vegan"},
    "vegetarian": {"vegetarian", "vegan"},
    "gluten_free": {"gluten_free"},
}


def _as_allergens(value):
    if value is None or isinstance(value, (set, frozenset, list, tuple)):
        return set(value) if value is not None else None
    return parse_allergens(value)


def is_safe(product_allergens, declared_allergens):
    """True when the product can be shown to a villager with these declared allergens.

    product_allergens: set/list, a raw CSV string like 'eggs|milk', or None/'' if unknown.
    """
    declared = set(declared_allergens or [])
    if not declared:
        return True
    allergens = _as_allergens(product_allergens)
    if allergens is None:
        return False
    return not (allergens & declared)


def fits_diets(category, labels, declared_diets):
    """True when an edible product carries a label matching every declared diet."""
    diets = set(declared_diets or [])
    if not diets or category not in EDIBLE_CATEGORIES:
        return True
    labels = labels if isinstance(labels, (set, frozenset)) else split_list(labels)
    return all(labels & DIET_LABELS.get(diet, {diet}) for diet in diets)


def exclusion_reason(product, villager):
    """Why a product is excluded for this villager, or None if it can be shown."""
    if not is_safe(product["allergen_set"], villager.allergens):
        if product["allergen_set"] is None:
            return "allergens_unknown"
        return "declared_allergen"
    if not fits_diets(product["category"], product["label_set"], villager.diets):
        return "declared_diet"
    return None


def safe_mask(catalog, villager):
    """Boolean Series over the catalog: True for products this villager can be shown."""
    return catalog.apply(lambda product: exclusion_reason(product, villager) is None, axis=1)
