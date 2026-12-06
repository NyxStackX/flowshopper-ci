import os
from pathlib import Path

import pandas as pd

from .allergens import INGESTIBLE_CATEGORIES

DATA_DIR = Path(os.environ.get("RECO_DATA_DIR", Path(__file__).resolve().parent.parent / "data"))

# What an EMPTY allergens cell means for an ingestible product:
#   "strict"  -> unknown (None). Never safe for a villager who declared an allergen.
#   "lenient" -> "no allergen" (empty set). Only if the data owner confirms it.
UNKNOWN_ALLERGEN_POLICY = os.environ.get("RECO_UNKNOWN_ALLERGEN_POLICY", "strict")


def _split(value):
    if isinstance(value, str) and value:
        return frozenset(value.split("|"))
    return frozenset()


def _product_allergens(value, category, policy):
    if isinstance(value, str) and value.strip():
        return frozenset(value.split("|"))
    if category in INGESTIBLE_CATEGORIES and policy == "strict":
        return None
    return frozenset()


def load_catalog(data_dir=DATA_DIR, unknown_policy=None):
    policy = unknown_policy or os.environ.get("RECO_UNKNOWN_ALLERGEN_POLICY", UNKNOWN_ALLERGEN_POLICY)
    df = pd.read_csv(Path(data_dir) / "flowshopper_catalog.csv")
    df["allergens"] = pd.Series(
        [_product_allergens(a, c, policy) for a, c in zip(df["allergens"], df["category"])],
        index=df.index, dtype=object)
    df["labels"] = df["labels"].map(_split)
    return df


def load_orders(data_dir=DATA_DIR):
    return pd.read_csv(Path(data_dir) / "flowshopper_orders.csv", parse_dates=["order_date"])


def load_users(data_dir=DATA_DIR):
    df = pd.read_csv(Path(data_dir) / "flowshopper_users.csv")
    df["declared_diets"] = df["declared_diets"].map(_split)
    df["declared_allergens"] = df["declared_allergens"].map(_split)
    df["favorite_categories"] = df["favorite_categories"].map(_split)
    return df


def catalog_allergens(catalog):
    """product id -> frozenset of allergens, or None when unknown."""
    return dict(zip(catalog["id"], catalog["allergens"]))


def declared_allergens(users):
    """user id -> frozenset of allergens the villager declared (and nothing else)."""
    return dict(zip(users["user_id"], users["declared_allergens"]))


def declared_diets(users):
    """user id -> frozenset of diets the villager declared (and nothing else)."""
    return dict(zip(users["user_id"], users["declared_diets"]))


def catalog_diet_info(catalog):
    """product id -> (category, labels)."""
    return dict(zip(catalog["id"], zip(catalog["category"], catalog["labels"])))