from src.allergens import fits_diets, is_safe, safe_mask
from src.data import Villager, parse_allergens


def test_declared_allergen_is_never_safe():
    assert not is_safe(["gluten", "milk"], ["milk"])


def test_unknown_allergens_are_never_safe():
    assert not is_safe(None, ["milk"])


def test_no_overlap_is_safe():
    assert is_safe(["soy"], ["milk"])


def test_raw_csv_string_is_split_on_pipes():
    # 'eggs|gluten|milk' must not be read letter by letter
    assert not is_safe("eggs|gluten|milk", ["milk"])
    assert is_safe("eggs|gluten", ["milk"])


def test_empty_csv_field_is_unknown_not_safe():
    assert parse_allergens("") is None
    assert not is_safe("", ["milk"])


def test_villager_without_declared_allergen_sees_everything():
    assert is_safe(None, [])
    assert is_safe("milk", [])


def test_diets_use_labels_on_edible_products_only():
    assert fits_diets("Food", {"vegan"}, {"vegetarian"})
    assert not fits_diets("Food", {"vegetarian"}, {"vegan"})
    assert not fits_diets("Food", set(), {"gluten_free"})
    assert fits_diets("Household", set(), {"vegan"})


def test_safe_mask_on_catalog(dataset):
    allowed = set(dataset.catalog.index[safe_mask(dataset.catalog, Villager("V-B", allergens={"milk"}))])
    assert "P-MILK" not in allowed            # declared allergen
    assert "P-APPLE" not in allowed           # unknown allergens
    assert "P-SOAP" not in allowed            # unknown allergens
    assert {"P-BREAD", "P-RICE", "P-HAM"} <= allowed
