"""Common evaluation protocol, shared by every feature.

Provisional protocol (to align with the official one once it is received, see DECISIONS.md):
- held-out data: the last order of every villager (highest order_number);
- training data: every order placed before it, nothing after (no leakage);
- k = 5, because villagers get short lists;
- metrics: Precision@5, Recall@5, NDCG@5, hit rate (at least one right product),
  and catalog coverage (share of the catalog that appears in at least one list);
- the allergen and diet filter is applied before ranking, as in production.

Usage (from reco/):  python -m src.evaluate
"""
import argparse
import json
import math
import time

import pandas as pd

from src import data as data_module
from src.allergens import safe_mask
from src.features import popular_usual as pu

K = 5


def split_last_order(orders):
    """Held-out = each villager's last order. Returns (train, test)."""
    last_number = orders.groupby("user_id")["order_number"].transform("max")
    is_test = orders["order_number"] == last_number
    return orders[~is_test], orders[is_test]


def precision_recall_ndcg(recommended, relevant, k=K):
    hits = [1 if pid in relevant else 0 for pid in recommended[:k]]
    n_hits = sum(hits)
    precision = n_hits / k
    recall = n_hits / len(relevant) if relevant else 0.0
    dcg = sum(hit / math.log2(rank + 2) for rank, hit in enumerate(hits))
    ideal = sum(1 / math.log2(rank + 2) for rank in range(min(len(relevant), k)))
    ndcg = dcg / ideal if ideal else 0.0
    return precision, recall, ndcg, 1.0 if n_hits else 0.0


class SafeProducts:
    """Allowed product ids per (declared allergens, declared diets), cached."""

    def __init__(self, catalog):
        self.catalog = catalog
        self.cache = {}

    def for_villager(self, villager):
        key = (frozenset(villager.allergens), frozenset(villager.diets))
        if key not in self.cache:
            mask = safe_mask(self.catalog, villager)
            self.cache[key] = set(self.catalog.index[mask])
        return self.cache[key]


def evaluate(recommend, test, villagers, k=K, catalog_size=None):
    """recommend(user_id) -> list of product ids. Returns averaged metrics."""
    truth = test.groupby("user_id")["product_id"].apply(set)
    totals = [0.0, 0.0, 0.0, 0.0]
    shown = set()
    users = 0
    for user_id, relevant in truth.items():
        recommended = recommend(user_id)[:k]
        shown.update(recommended)
        for i, value in enumerate(precision_recall_ndcg(recommended, relevant, k)):
            totals[i] += value
        users += 1
    names = ("precision@5", "recall@5", "ndcg@5", "hit_rate@5")
    result = {name: round(total / users, 4) for name, total in zip(names, totals)}
    if catalog_size:
        result["coverage"] = round(len(shown) / catalog_size, 4)
    result["villagers"] = users
    return result


def run(dataset=None):
    dataset = dataset or data_module.load()
    catalog, villagers = dataset.catalog, dataset.villagers
    train, test = split_last_order(dataset.orders)
    reference = train["order_date"].max()
    safe = SafeProducts(catalog)
    in_stock = set(catalog.index[catalog["stock"] > 0])
    by_user = {uid: group for uid, group in train.groupby("user_id")}
    results = {}

    for method in pu.POPULAR_METHODS:
        scores = pu.popular_scores(train, method, reference)

        def recommend(uid, scores=scores, method=method):
            allowed = safe.for_villager(villagers[uid]) & in_stock
            return [r["product_id"] for r in pu.rank_popular(scores, allowed, K, method)]

        results[f"popular / {method}"] = evaluate(recommend, test, villagers, K, len(catalog))

    for method in pu.USUAL_METHODS:
        def recommend(uid, method=method):
            user_orders = by_user.get(uid)
            if user_orders is None:
                return []
            allowed = safe.for_villager(villagers[uid])
            items = pu.rank_usual(user_orders, allowed, K, method, reference, with_reasons=False)
            return [r["product_id"] for r in items]

        results[f"usual / {method}"] = evaluate(recommend, test, villagers, K, len(catalog))

    return results


def main():
    parser = argparse.ArgumentParser(description="Evaluate the recommendation baselines.")
    parser.add_argument("--json", help="also write the results to this JSON file")
    args = parser.parse_args()
    start = time.perf_counter()
    try:
        results = run()
    except data_module.DataError as error:
        raise SystemExit(f"Evaluation failed: {error}")
    table = pd.DataFrame(results).T
    print(f"Protocol: last order of each villager held out, k={K}\n")
    print(table.to_string())
    print(f"\nDone in {time.perf_counter() - start:.1f} s")
    if args.json:
        with open(args.json, "w", encoding="utf-8") as handle:
            json.dump(results, handle, indent=2)


if __name__ == "__main__":
    main()
