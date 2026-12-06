import pandas as pd

from src.data import catalog_allergens
from src.features.picked_for_you import PickedForYou, PopularUnseen
from src.recommend import recommend


def catalog():
    rows = [("A", "Alpha bread", "dark rye bread", "Bakery", frozenset()),
            ("B", "Beta soap", "lavender hand soap", "Cleaning", frozenset()),
            ("C", "Gamma cheese", "aged cheese wheel", "Dairy", frozenset({"milk"})),
            ("D", "Delta pasta", "dry spaghetti pasta", "Pantry", frozenset()),
            ("E", "Epsilon tea", "green tea leaves", "Drinks", frozenset()),
            ("N", "Nu rye roll", "dark rye bread roll", "Bakery", frozenset())]   # nobody buys N
    return pd.DataFrame([dict(id=i, name=n, description=d, brand=n.split()[0], category="Food",
                              subcategory=s, labels=frozenset(), allergens=a, stock=10,
                              unit_price_bells=100.0, unit_price_basis="per kg", price_bells=100)
                         for i, n, d, s, a in rows])


def orders(baskets):
    rows = []
    for user, items in baskets.items():
        for n, basket in enumerate(items, 1):
            rows += [dict(order_id=f"{user}-{n}", user_id=user, order_number=n,
                          order_date=pd.Timestamp("2026-01-01"), product_id=p, quantity=1) for p in basket]
    return pd.DataFrame(rows)


# U1 and U2 share A, B and C; only U2 also bought D and E.
TRAIN = orders({"U1": [["A", "B", "C"]], "U2": [["A", "B", "C", "D"], ["A", "B", "C", "E"]],
                "U3": [["A", "B", "C", "D"]]})


def ids(result):
    return [p for p, _ in result]


def test_never_recommends_a_product_already_bought():
    model = PickedForYou("knn").fit(TRAIN, catalog())
    assert not set(ids(model.rank("U2"))) & {"A", "B", "C", "D", "E"}


def test_collaborative_signal_finds_what_similar_villagers_bought():
    recs = ids(PickedForYou("knn").fit(TRAIN, catalog()).rank("U1"))
    assert recs[0] == "D"


def test_reason_points_to_something_the_villager_knows():
    reason = dict(PickedForYou("knn").fit(TRAIN, catalog()).rank("U1"))["D"]
    assert reason.startswith("villagers who buy") and "also buy this" in reason


def test_hybrid_can_suggest_a_product_nobody_bought():
    recs = ids(PickedForYou("weighted", alpha=0.5).fit(TRAIN, catalog()).rank("U1"))
    assert "N" in recs
    assert "N" not in ids(PickedForYou("knn").fit(TRAIN, catalog()).rank("U1"))


def test_unknown_villager_gets_an_empty_list_not_an_error():
    assert PickedForYou("weighted").fit(TRAIN, catalog()).rank("NOBODY") == []


def test_out_of_stock_product_is_never_recommended():
    cat = catalog()
    cat.loc[cat["id"] == "D", "stock"] = 0
    assert "D" not in ids(PickedForYou("knn").fit(TRAIN, cat).rank("U1"))


def test_declared_allergen_is_never_recommended_through_recommend():
    cat = catalog()
    recs = ids(recommend(PickedForYou("knn").fit(TRAIN, cat), "U1", 5,
                         {"U1": frozenset({"gluten"})}, {**catalog_allergens(cat), "D": frozenset({"gluten"})}))
    assert "D" not in recs


def test_baseline_only_suggests_unseen_products():
    model = PopularUnseen().fit(TRAIN)
    assert not set(ids(model.rank("U2"))) & {"A", "B", "C", "D", "E"}