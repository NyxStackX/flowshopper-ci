import pandas as pd

from reco.src.features.similar import Similar


def make_catalog():
    return pd.DataFrame([
        {
            "id": "P1",
            "category": "Food",
            "subcategory": "Bakery",
            "labels": frozenset({"vegan"}),
            "price_bells": 100,
            "size": 400,
            "unit": "g",
            "nutriscore": "B",
        },
        {
            "id": "P2",
            "category": "Food",
            "subcategory": "Bakery",
            "labels": frozenset({"vegan"}),
            "price_bells": 110,
            "size": 450,
            "unit": "g",
            "nutriscore": "B",
        },
        {
            "id": "P3",
            "category": "Drinks",
            "subcategory": "Juice",
            "labels": frozenset({"organic"}),
            "price_bells": 300,
            "size": 1,
            "unit": "l",
            "nutriscore": "D",
        },
    ])


def test_closest_product_is_first():
    model = Similar().fit(make_catalog())
    results = model.rank("P1")

    assert results[0][0] == "P2"


def test_product_does_not_recommend_itself():
    model = Similar().fit(make_catalog())
    results = model.rank("P1")

    assert "P1" not in [product_id for product_id, _ in results]


def test_unknown_product_returns_empty_list():
    model = Similar().fit(make_catalog())

    assert model.rank("UNKNOWN") == []


def test_recommendation_limit():
    model = Similar(n_recommendations=1).fit(make_catalog())

    assert len(model.rank("P1")) <= 1


def test_fit_returns_model():
    model = Similar()

    assert model.fit(make_catalog()) is model
