from .allergens import is_safe, respects_diets


def recommend(model, user_id, k, declared_allergens, catalog_allergens,
              declared_diets=None, catalog_diets=None):
    """Top-k suggestions of `model` for a villager, after the safety filters.

    The first five arguments are the ones the evaluation protocol uses. The diet
    arguments are optional so the protocol is unchanged.
    """
    allergens = declared_allergens.get(user_id, frozenset())
    diets = (declared_diets or {}).get(user_id, frozenset())
    out = []
    for product_id, reason in model.rank(user_id):
        if allergens and not is_safe(catalog_allergens.get(product_id), allergens):
            continue
        if diets and catalog_diets is not None:
            category, labels = catalog_diets.get(product_id, (None, None))
            if not respects_diets(category, labels, diets):
                continue
        out.append((product_id, reason))
        if len(out) == k:
            break
    return out