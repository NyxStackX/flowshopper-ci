"""Feature 1: "Popular on the island" and "Your usual products".

No learning here: these lists are the baseline every other feature is compared to.
Several definitions are implemented so they can be compared with the same protocol
(see src/evaluate.py and docs/MODEL_COMPARISON.md).

Every function returns a list of dicts: product_id, score, reason.
"""
import pandas as pd

# ---------------------------------------------------------------- popular

POPULAR_METHODS = ("order_count", "distinct_buyers", "recent_buyers")
RECENT_DAYS = 30


def popular_scores(orders, method="recent_buyers", reference_date=None):
    """Score every product bought in `orders`.

    order_count     : number of order lines (a product bought often by a few villagers ranks high)
    distinct_buyers : number of different villagers who bought it
    recent_buyers   : distinct villagers over the last RECENT_DAYS days before reference_date
    """
    if method == "order_count":
        return orders.groupby("product_id").size()
    if method == "distinct_buyers":
        return orders.groupby("product_id")["user_id"].nunique()
    if method == "recent_buyers":
        reference_date = reference_date or orders["order_date"].max()
        start = reference_date - pd.Timedelta(days=RECENT_DAYS)
        recent = orders[orders["order_date"] > start]
        return recent.groupby("product_id")["user_id"].nunique()
    raise ValueError(f"Unknown popularity method: {method}")


def popular_reason(method, value):
    value = int(value)
    if method == "order_count":
        return f"Bought {value} times on the island"
    if method == "recent_buyers":
        return f"Bought by {value} villagers this month"
    return f"Bought by {value} villagers on the island"


def rank_popular(scores, allowed=None, k=5, method="recent_buyers"):
    """Top-k of precomputed popularity scores, keeping only allowed product ids."""
    ranked = scores.sort_values(ascending=False, kind="stable")
    if allowed is not None:
        ranked = ranked[ranked.index.isin(allowed)]
    return [
        {"product_id": pid, "score": float(value), "reason": popular_reason(method, value)}
        for pid, value in ranked.head(k).items()
    ]


# ---------------------------------------------------------------- usual

USUAL_METHODS = ("frequency", "last_orders", "recency_weighted")
LAST_ORDERS = 10
HALF_LIFE_DAYS = 30


def usual_scores(user_orders, method="recency_weighted", reference_date=None):
    """Score the products a villager already bought.

    frequency        : number of the villager's orders containing the product
    last_orders      : number of their last LAST_ORDERS orders containing it
    recency_weighted : each order counts 0.5 ** (age / HALF_LIFE_DAYS), so a product
                       bought 3 times last month beats one bought 10 times last year
    """
    if user_orders.empty:
        return pd.Series(dtype=float)
    per_order = user_orders.drop_duplicates(["order_id", "product_id"])
    if method == "frequency":
        return per_order.groupby("product_id").size().astype(float)
    if method == "last_orders":
        last = per_order["order_number"].drop_duplicates().nlargest(LAST_ORDERS)
        recent = per_order[per_order["order_number"].isin(last)]
        return recent.groupby("product_id").size().astype(float)
    if method == "recency_weighted":
        reference_date = reference_date or per_order["order_date"].max()
        age_days = (reference_date - per_order["order_date"]).dt.days.clip(lower=0)
        weights = 0.5 ** (age_days / HALF_LIFE_DAYS)
        return weights.groupby(per_order["product_id"]).sum()
    raise ValueError(f"Unknown usual method: {method}")


def usual_reason(user_orders, product_id):
    """Reason in the villager's words: 'In 8 of your last 10 orders'."""
    numbers = user_orders["order_number"].drop_duplicates().nlargest(LAST_ORDERS)
    window = len(numbers)
    in_window = user_orders[
        user_orders["order_number"].isin(numbers) & (user_orders["product_id"] == product_id)
    ]["order_id"].nunique()
    if in_window:
        return f"In {in_window} of your last {window} orders"
    total = user_orders[user_orders["product_id"] == product_id]["order_id"].nunique()
    return f"You bought it {total} times before"


def rank_usual(user_orders, allowed=None, k=5, method="recency_weighted", reference_date=None,
               with_reasons=True):
    scores = usual_scores(user_orders, method, reference_date)
    ranked = scores.sort_values(ascending=False, kind="stable")
    if allowed is not None:
        ranked = ranked[ranked.index.isin(allowed)]
    items = []
    for pid, value in ranked.head(k).items():
        item = {"product_id": pid, "score": round(float(value), 4)}
        if with_reasons:
            item["reason"] = usual_reason(user_orders, pid)
        items.append(item)
    return items
