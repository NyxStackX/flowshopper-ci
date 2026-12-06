"""Feature 4 (recommended for you): approaches vs baseline, on the common protocol.

Two views, both with the SAME split, metrics and k as the protocol (src/evaluation.py):
  1. common protocol: targets = everything in the villager's next order;
  2. discovery: same function, targets restricted to products the villager had NEVER bought
     (the purpose of this feature). The protocol itself is not changed.
Coverage of the catalog and share of bestsellers are reported too.

Run from reco/:  python scripts/evaluate_feature4.py
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.data import (catalog_allergens, declared_allergens, load_catalog, load_orders,
                      load_users)
from src.evaluation import CUTOFF, K, evaluate, temporal_split
from src.features.picked_for_you import ContentIndex, PickedForYou, PopularUnseen
from src.recommend import recommend


def coverage(model, users, cat_all, declared, catalog_size, bestsellers):
    seen, from_best, total = set(), 0, 0
    for user in users:
        recs = [p for p, _ in recommend(model, user, K, declared, cat_all)]
        seen.update(recs)
        total += len(recs)
        from_best += sum(p in bestsellers for p in recs)
    return len(seen) / catalog_size, (from_best / total if total else 0.0)


def main():
    catalog, orders, users = load_catalog(), load_orders(), load_users()
    cat_all, declared = catalog_allergens(catalog), declared_allergens(users)
    train, targets = temporal_split(orders)
    bought = train.groupby("user_id")["product_id"].agg(set).to_dict()
    warm = [u for u in sorted(bought) if u in targets]
    new_targets = {u: targets[u] - bought[u] for u in warm}
    discovery_users = [u for u in warm if new_targets[u]]
    bestsellers = set(train.groupby("product_id").size().nlargest(20).index)
    print(f"cutoff {CUTOFF} | warm villagers {len(warm)} | with at least one NEW product in their "
          f"next order {len(discovery_users)} | k={K}\n")

    content = ContentIndex(catalog) 
    models = [
        PopularUnseen(),
        PickedForYou("knn", content=content, name="item_knn"),
        PickedForYou("content", content=content, name="content_profile"),
        PickedForYou("weighted", alpha=0.7, content=content, name="hybrid_weighted_a0.7"),
        PickedForYou("weighted", alpha=0.7, pop_penalty=0.5, content=content, name="hybrid_weighted_a0.7_diverse"),
        PickedForYou("rerank", content=content, name="hybrid_rerank"),
    ]
    print(f"| Approach | P@{K} (common) | NDCG@{K} (common) | P@{K} (discovery) | Recall@{K} (discovery) "
          f"| NDCG@{K} (discovery) | Hit (discovery) | Catalog coverage | Share of top-20 bestsellers | Fit (s) |")
    print("|---|---|---|---|---|---|---|---|---|---|")
    for model in models:
        t0 = time.time()
        model.fit(train, catalog)
        fit_s = time.time() - t0
        common = evaluate(model, targets, warm, declared, cat_all)
        disc = evaluate(model, new_targets, discovery_users, declared, cat_all)
        cov, best = coverage(model, warm, cat_all, declared, len(catalog), bestsellers)
        print(f"| {model.name} | {common['precision']:.3f} | {common['ndcg']:.3f} | {disc['precision']:.3f} "
              f"| {disc['recall']:.3f} | {disc['ndcg']:.3f} | {disc['hit_rate']:.3f} | {cov:.2f} | {best:.2f} | {fit_s:.1f} |")

    try:
        from src.features.popular_usual import Usual
        usual = Usual(half_life=5).fit(train)
        r = evaluate(usual, targets, warm, declared, cat_all)
        print(f"\nFor reference, on the common protocol the 'usual' baseline of feature 1 scores "
              f"P@{K} {r['precision']:.3f}, NDCG@{K} {r['ndcg']:.3f}: it re-suggests what villagers already buy, "
              f"so this feature (new products only) cannot compete there and is judged on discovery.")
    except Exception as error:  # the reference is optional
        print(f"\n(reference 'usual' baseline skipped: {error})")


if __name__ == "__main__":
    main()