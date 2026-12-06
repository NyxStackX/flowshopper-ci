"""Safety rules: declared allergens and declared diets.

Only what the villager DECLARED is used here. Nothing is ever inferred from purchases.
"""


INGESTIBLE_CATEGORIES = frozenset({"Food", "Beverages", "Baby"})

DIET_ACCEPTS = {
    "vegan": frozenset({"vegan"}),
    "vegetarian": frozenset({"vegetarian", "vegan"}),
    "gluten_free": frozenset({"gluten_free"}),
}


def is_safe(product_allergens, declared_allergens):
    """False if the allergens are unknown (None) or overlap the declared ones."""
    if product_allergens is None:
        return False
    return not (set(product_allergens) & set(declared_allergens))


def filter_safe(product_ids, declared, catalog_allergens):
    return [p for p in product_ids if is_safe(catalog_allergens.get(p), declared)]


def respects_diets(category, labels, declared_diets):
    """True if the product satisfies every declared diet.

    Non-ingestible products are not concerned. A food product without the matching
    label is NOT assumed compatible.
    """
    if not declared_diets:
        return True
    if category not in INGESTIBLE_CATEGORIES:
        return True
    present = set(labels or ())
    return all(present & DIET_ACCEPTS.get(diet, frozenset({diet})) for diet in declared_diets)