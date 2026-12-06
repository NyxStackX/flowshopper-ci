"""Feature 5 (cold start): quality as a function of the number of orders a villager has placed.

Simulation: for each villager of the population, only their LAST m orders before the cutoff are
known (m = 0 simulates a brand-new villager). The island's popularity still uses the full train
set (it is not the villager's history). Same split, metrics and k as the protocol.
The population is the same for every m: villagers with at least max(M_LIST) orders before the cutoff.

Run from reco/:  python scripts/evaluate_feature5.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pandas as pd

from src.data import (catalog_allergens, declared_allergens, load_catalog, load_orders,
                      load_users)
from src.evaluation import CUTOFF, K, evaluate, temporal_split
from src.features.cold_start import ColdStart, GlobalPopular

M_LIST = [0, 1, 2, 3, 5, 8, 13]


def last_orders(train, m):
    if m == 0:
        return train.iloc[0:0]
    rank_from_end = train.groupby("user_id")["order_number"].rank(method="dense", ascending=False)
    return train[rank_from_end <= m]


def main():
    catalog, orders, users = load_catalog(), load_orders(), load_users()
    cat_all, declared = catalog_allergens(catalog), declared_allergens(users)
    train, targets = temporal_split(orders)
    n_orders = train.groupby("user_id")["order_number"].nunique()
    population = [u for u in sorted(n_orders[n_orders >= max(M_LIST)].index) if u in targets]
    no_prefs = users.assign(favorite_categories=[frozenset()] * len(users))
    with_prefs = int((users["favorite_categories"].map(len) > 0).sum())
    print(f"cutoff {CUTOFF} | population {len(population)} villagers | k={K} | "
          f"{with_prefs}/{len(users)} villagers stated favorite categories\n")

    baseline = GlobalPopular().fit(train)
    base = evaluate(baseline, targets, population, declared, cat_all)

    print(f"| Known orders | Island popular (baseline) P@{K} | Cold start, no stated prefs P@{K} "
          f"| Cold start P@{K} | Cold start NDCG@{K} | Cold start hit rate | Hard switch at 3 orders P@{K} |")
    print("|---|---|---|---|---|---|---|")
    for m in M_LIST:
        hist = last_orders(train, m)
        blended = ColdStart().fit(train, catalog, users, history=hist)
        nopref = ColdStart(use_preferences=False).fit(train, catalog, no_prefs, history=hist)
        hard = ColdStart(hard_switch_at=3).fit(train, catalog, users, history=hist)
        r, rn, rh = (evaluate(x, targets, population, declared, cat_all) for x in (blended, nopref, hard))
        print(f"| {m} | {base['precision']:.3f} | {rn['precision']:.3f} | {r['precision']:.3f} "
              f"| {r['ndcg']:.3f} | {r['hit_rate']:.3f} | {rh['precision']:.3f} |")


if __name__ == "__main__":
    main()