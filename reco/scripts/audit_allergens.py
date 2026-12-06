"""Read-only audit: what does an EMPTY allergens cell mean, and what does each policy cost?

Run from reco/:  python scripts/audit_allergens.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import numpy as np

from src.allergens import INGESTIBLE_CATEGORIES, is_safe
from src.data import catalog_allergens, load_catalog, load_users


def main():
    strict, lenient = load_catalog(unknown_policy="strict"), load_catalog(unknown_policy="lenient")
    users = load_users()
    print("Products whose allergens are UNKNOWN under the strict policy, by category:")
    unknown = strict[strict["allergens"].isna() | strict["allergens"].map(lambda a: a is None)]
    print(unknown.groupby("category").size().to_string() or "none")
    print(f"\nIngestible products: {strict['category'].isin(INGESTIBLE_CATEGORIES).sum()} / {len(strict)}")
    print("\nIngestible products with an empty allergens cell, by subcategory:")
    ing = strict[strict["category"].isin(INGESTIBLE_CATEGORIES)]
    empty = ing[ing["allergens"].map(lambda a: a is None)]
    print(pd_counts(empty, ing))

    allergic = users[users["declared_allergens"].map(len) > 0]
    print(f"\nVillagers with declared allergens: {len(allergic)} / {len(users)}")
    for label, catalog in (("strict ", strict), ("lenient", lenient)):
        allergens = catalog_allergens(catalog)
        eligible = [sum(is_safe(a, d) for a in allergens.values()) for d in allergic["declared_allergens"]]
        print(f"{label}: products a declared-allergic villager may be offered: "
              f"mean {np.mean(eligible):.0f}, min {min(eligible)} (catalog {len(catalog)})")
    print("\nIf 'strict' leaves too little, ask the data owner what an empty cell means,\n"
          "then set RECO_UNKNOWN_ALLERGEN_POLICY=lenient and write the decision in DECISIONS.md.")


def pd_counts(empty, ing):
    total = ing.groupby("subcategory").size()
    part = empty.groupby("subcategory").size().reindex(total.index, fill_value=0)
    return "\n".join(f"  {sub:<28} {part[sub]:>3} / {total[sub]:<3}" for sub in total.index)


if __name__ == "__main__":
    main()