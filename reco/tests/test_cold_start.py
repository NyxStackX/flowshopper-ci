import pandas as pd

from src.data import catalog_allergens, declared_allergens
from src.features.cold_start import ColdStart, GlobalPopular
from src.recommend import recommend


def catalog():
    rows = [("P1", "Baguette", "Food", "Bakery", frozenset()),
            ("P2", "Croissant", "Food", "Bakery", frozenset({"gluten"})),
            ("P3", "Milk", "Food", "Dairy & Eggs", frozenset({"milk"})),
            ("P4", "Cheese", "Food", "Dairy & Eggs", frozenset({"milk"})),
            ("P5", "Soap", "Household", "Cleaning", frozenset()),
            ("P6", "Frozen peas", "Food", "Frozen", frozenset())]
    return pd.DataFrame([dict(id=i, name=n, category=c, subcategory=s, allergens=a, stock=10)
                         for i, n, c, s, a in rows])


def orders(rows):
    return pd.DataFrame([dict(order_id=f"{u}-{n}", user_id=u, order_number=n,
                              order_date=pd.Timestamp("2026-01-01") + pd.Timedelta(days=7 * n),
                              product_id=p, quantity=1) for u, n, p in rows])


# island popularity: P3 > P1 > P5 > P6 > P2 > P4
TRAIN = orders([("A", 1, "P3"), ("A", 2, "P3"), ("A", 3, "P3"), ("B", 1, "P1"), ("B", 2, "P1"),
                ("C", 1, "P5"), ("D", 1, "P6"), ("E", 1, "P2"), ("F", 1, "P4")])


def users(favorites):
    return pd.DataFrame([dict(user_id="NEW", favorite_categories=frozenset(favorites))])


def ids(result):
    return [p for p, _ in result]


def test_new_villager_without_preferences_gets_the_island_popular_products():
    model = ColdStart().fit(TRAIN, catalog(), users([]))
    assert ids(model.rank("NEW"))[:2] == ids(GlobalPopular().fit(TRAIN).rank("NEW"))[:2] == ["P3", "P1"]


def test_stated_favorite_category_comes_first():
    model = ColdStart().fit(TRAIN, catalog(), users(["Bakery"]))
    assert catalog().set_index("id").loc[ids(model.rank("NEW"))[0], "subcategory"] == "Bakery"


def test_preferences_sent_by_the_site_for_an_unknown_account():
    model = ColdStart().fit(TRAIN, catalog(), None)
    assert ids(model.rank("BRAND-NEW", favorites={"Frozen"}))[0] == "P6"


def test_every_suggestion_has_a_reason():
    model = ColdStart().fit(TRAIN, catalog(), users(["Bakery"]))
    assert all(reason for _, reason in model.rank("NEW"))


def test_history_progressively_takes_over():
    history = orders([("NEW", n, "P4") for n in range(1, 7)])     # 6 orders, always cheese
    model = ColdStart().fit(TRAIN, catalog(), users(["Bakery"]), history=history)
    first, reason = model.rank("NEW")[0]
    assert first == "P4" and "6 of your 6 orders" in reason


def test_one_order_is_not_enough_to_override_everything_in_a_hard_switch():
    history = orders([("NEW", 1, "P4")])
    soft = ColdStart(hard_switch_at=3).fit(TRAIN, catalog(), users([]), history=history)
    assert ids(soft.rank("NEW"))[0] == "P3"        # still the island popular product
    blend = ColdStart().fit(TRAIN, catalog(), users([]), history=history)
    assert "P4" in ids(blend.rank("NEW"))[:3]       # the blend already uses the history


def test_declared_allergen_is_never_recommended():
    model = ColdStart().fit(TRAIN, catalog(), users(["Dairy & Eggs"]))
    allergens = {"NEW": frozenset({"milk"})}
    recs = ids(recommend(model, "NEW", 6, allergens, catalog_allergens(catalog())))
    assert recs and "P3" not in recs and "P4" not in recs


def test_out_of_stock_product_is_never_recommended():
    cat = catalog()
    cat.loc[cat["id"] == "P3", "stock"] = 0
    assert "P3" not in ids(ColdStart().fit(TRAIN, cat, users([])).rank("NEW"))