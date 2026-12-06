"""Similar products: 3 approaches compared on the same sample of reference products.

There is no single right answer for similarity, so this reports proxy metrics (below) and
prints a qualitative check on a few reference products for the defense.

Run from reco/:  python scripts/evaluate_similar.py [FS-0001 FS-0100 ...]
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import numpy as np

from src.data import load_catalog
from src.features.similar import (GRADES, WEIGHTS_CATEGORY_ONLY, WEIGHTS_COMBINED,
                                  WEIGHTS_TEXT_ONLY, Similar, _family_key)

K, SAMPLE, SEED = 5, 300, 0
ALLERGENS = ["celery", "crustaceans", "eggs", "fish", "gluten", "milk", "molluscs",
             "mustard", "nuts", "peanuts", "sesame", "soy", "sulphites"]


def metrics(model, catalog, sample):
    p = model.products
    same_sub, jac, grade_gap, price_ok, family, violations, shown = [], [], [], [], 0, 0, set()
    n_recs, t0 = 0, time.time()
    for pid in sample:
        recs = [r for r, _ in model.rank(pid)][:K]
        for r in recs:
            a, b = p[pid], p[r]
            shown.add(r); n_recs += 1
            same_sub.append(a["subcategory"] == b["subcategory"])
            union = a["labels"] | b["labels"]
            if union:
                jac.append(len(a["labels"] & b["labels"]) / len(union))
            if a["nutriscore"] in GRADES and b["nutriscore"] in GRADES:
                grade_gap.append(abs(GRADES[a["nutriscore"]] - GRADES[b["nutriscore"]]))
            if a["unit_price"] and b["unit_price"] and a["basis"] == b["basis"]:
                price_ok.append(0.5 <= b["unit_price"] / a["unit_price"] <= 1.5)
            family += a["family"] is not None and a["family"] == b["family"]
        for allergen in ALLERGENS[:4]:  # safety check on a few declared allergens
            for r, _ in model.rank(pid, declared_allergens={allergen})[:K]:
                violations += (p[r]["allergens"] is None) or (allergen in p[r]["allergens"])
    ms = (time.time() - t0) / max(len(sample), 1) * 1000
    mean = lambda xs: float(np.mean(xs)) if xs else float("nan")
    return (mean(same_sub), mean(jac), mean(grade_gap), mean(price_ok), family,
            violations, len(shown) / len(catalog), ms)


def main():
    catalog = load_catalog()
    rng = np.random.default_rng(SEED)
    sample = list(rng.choice(catalog["id"].to_numpy(), size=min(SAMPLE, len(catalog)), replace=False))
    approaches = [("category_only (baseline)", WEIGHTS_CATEGORY_ONLY), ("text_only (TF-IDF)", WEIGHTS_TEXT_ONLY),
                  ("combined (chosen)", WEIGHTS_COMBINED)]
    print(f"{len(sample)} reference products, top {K}\n")
    print("| Approach | Same subcat. | Label Jaccard | Nutri-Score gap | Unit price within +/-50% "
          "| Other-size suggestions | Allergen violations | Catalog coverage | ms/query |")
    print("|---|---|---|---|---|---|---|---|---|")
    models = {}
    for name, weights in approaches:
        model = Similar(n_recommendations=K, weights=weights, name=name).fit(catalog)
        models[name] = model
        m = metrics(model, catalog, sample)
        print(f"| {name} | {m[0]:.2f} | {m[1]:.2f} | {m[2]:.2f} | {m[3]:.2f} | {m[4]} | {m[5]} | {m[6]:.2f} | {m[7]:.1f} |")

    refs = sys.argv[1:] or [catalog[catalog["subcategory"] == s]["id"].iloc[0]
                            for s in list(catalog["subcategory"].unique())[:6]]
    names = dict(zip(catalog["id"], catalog["name"]))
    print("\nQualitative check (combined approach):")
    for ref in refs:
        print(f"\n{ref} - {names.get(ref)}")
        for pid, reason in models["combined (chosen)"].rank(ref)[:K]:
            print(f"   {pid} - {names[pid]}: {reason}")


if __name__ == "__main__":
    main()