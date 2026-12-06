import pandas as pd

from src.data import catalog_allergens, declared_allergens, load_users
from src.evaluation import ndcg_at_k, precision_at_k, recall_at_k, temporal_split
from src.features.buy_again import BuyAgain
from src.features.popular_usual import Popular, Usual
from src.recommend import recommend


def test_popularity_definitions_differ(dataset):
    by_buyers = dict(Popular("buyers").fit(dataset.orders).rank(None))
    by_purchases = dict(Popular("purchases").fit(dataset.orders).rank(None))
    assert by_buyers["P-BREAD"] == "bought by 2 villagers on the island"
    assert by_purchases["P-BREAD"] == "bought 4 times on the island"


def test_recent_popularity_only_counts_the_window(dataset):
    ranked = [pid for pid, _ in Popular("buyers", window_days=10).fit(dataset.orders).rank(None)]
    assert "P-HAM" not in ranked      # bought on 1 October, before the last 10 days


def test_usual_recency_and_reason(dataset):
    ranked = Usual(half_life=5).fit(dataset.orders).rank("V-A")
    assert ranked[0] == ("P-BREAD", "in 3 of your 3 orders")


def test_usual_is_empty_without_history(dataset):
    assert Usual().fit(dataset.orders).rank("V-UNKNOWN") == []


def test_temporal_split_has_no_leakage(dataset):
    train, targets = temporal_split(dataset.orders, cutoff="2026-10-10")
    assert train["order_date"].max() < pd.Timestamp("2026-10-10")
    assert targets["V-A"] == {"P-BREAD", "P-SOAP"}     # first order after the cutoff


def test_recommend_applies_the_allergen_filter(dataset, data_dir):
    model = Usual().fit(dataset.orders)
    declared = declared_allergens(load_users(data_dir))
    allergens = catalog_allergens(dataset.catalog)
    recs = [pid for pid, _ in recommend(model, "V-B", 5, declared, allergens)]
    assert "P-MILK" not in recs and "P-BREAD" in recs


def test_metrics():
    recs, relevant = ["a", "x", "b", "y", "z"], {"a", "b"}
    assert precision_at_k(recs, relevant) == 0.4
    assert recall_at_k(recs, relevant) == 1.0
    assert 0 < ndcg_at_k(recs, relevant) < 1


def test_buy_again_ranks_regular_products_first(rich_dataset):
    model = BuyAgain("logreg").fit(rich_dataset.orders, rich_dataset.catalog.reset_index(drop=True))
    scored = model.scored("V-R01")
    assert scored and scored[0][0] == "P-BREAD"            # in every order
    assert all(0.0 <= proba <= 1.0 for _, proba, _ in scored)
    assert all(reason for _, _, reason in scored)


def test_buy_again_stays_quiet_under_the_threshold(rich_dataset):
    model = BuyAgain("logreg", min_proba=0.99).fit(rich_dataset.orders,
                                                    rich_dataset.catalog.reset_index(drop=True))
    assert all(proba >= 0.99 for pid, proba, _ in model.scored("V-R01") if pid in dict(model.rank("V-R01")))
