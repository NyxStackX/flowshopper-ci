import pandas as pd

from src.evaluate import precision_recall_ndcg, split_last_order
from src.features import popular_usual as pu


def test_popularity_definitions_differ(dataset):
    orders = dataset.orders
    by_count = pu.popular_scores(orders, "order_count")
    by_buyers = pu.popular_scores(orders, "distinct_buyers")
    assert by_count["P-BREAD"] == 4       # 4 order lines
    assert by_buyers["P-BREAD"] == 2      # but only 2 villagers


def test_recent_popularity_only_counts_last_days(dataset):
    scores = pu.popular_scores(dataset.orders, "recent_buyers", pd.Timestamp("2026-10-31"))
    assert "P-BREAD" in scores and scores["P-BREAD"] == 2
    assert scores.get("P-HAM", 0) == 0   # bought on 1 October, outside the last 30 days


def test_usual_recency_beats_old_frequency(dataset):
    orders = dataset.orders[dataset.orders["user_id"] == "V-A"]
    ranked = pu.rank_usual(orders, k=3, reference_date=pd.Timestamp("2026-10-31"))
    assert ranked[0]["product_id"] == "P-BREAD"
    assert ranked[0]["reason"] == "In 3 of your last 3 orders"


def test_usual_respects_allowed_products(dataset):
    orders = dataset.orders[dataset.orders["user_id"] == "V-A"]
    ranked = pu.rank_usual(orders, allowed={"P-SOAP"}, k=5)
    assert [r["product_id"] for r in ranked] == ["P-SOAP"]


def test_every_suggestion_has_a_reason(dataset):
    scores = pu.popular_scores(dataset.orders, "distinct_buyers")
    for item in pu.rank_popular(scores, k=3, method="distinct_buyers"):
        assert item["reason"].startswith("Bought by")


def test_split_holds_out_last_order_without_leakage(dataset):
    train, test = split_last_order(dataset.orders)
    assert set(test["order_id"]) == {"O-3", "O-4", "O-6"}
    for user_id, group in test.groupby("user_id"):
        held_out_number = group["order_number"].iloc[0]
        assert (train[train["user_id"] == user_id]["order_number"] < held_out_number).all()


def test_metrics():
    precision, recall, ndcg, hit = precision_recall_ndcg(["a", "x", "b", "y", "z"], {"a", "b"}, k=5)
    assert precision == 0.4 and recall == 1.0 and hit == 1.0
    assert 0 < ndcg < 1
