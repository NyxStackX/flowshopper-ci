"""Loading of the provided CSV files (catalog, purchase history, villagers).

The data folder comes from the RECO_DATA_DIR environment variable and defaults
to reco/data/, so the project runs on another machine without editing the code.
"""
import os
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd

DATA_DIR = Path(os.environ.get("RECO_DATA_DIR", Path(__file__).resolve().parent.parent / "data"))

CATALOG_FILE = "flowshopper_catalog.csv"
ORDERS_FILE = "flowshopper_orders.csv"
USERS_FILE = "flowshopper_users.csv"


class DataError(Exception):
    """Explicit failure when the provided data cannot be loaded."""


def _split(value):
    """'eggs|gluten|milk' -> frozenset({'eggs', 'gluten', 'milk'}); empty or missing -> frozenset()."""
    if isinstance(value, str) and value.strip():
        return frozenset(part.strip() for part in value.split("|") if part.strip())
    return frozenset()


def parse_allergens(value):
    """Allergens of a product, or None when the field is empty.

    The catalog does not tell "no allergen" from "unknown", so an empty field is
    unknown and is never treated as safe (see DECISIONS.md).
    """
    allergens = _split(value)
    return allergens if allergens else None


def _path(data_dir, name):
    path = Path(data_dir) / name
    if not path.exists():
        raise DataError(f"Missing data file {path}. Copy the provided CSV files there or set RECO_DATA_DIR.")
    return path


def load_catalog(data_dir=DATA_DIR, unknown_policy=None):
    """Catalog with 'allergens' as a frozenset (None when unknown) and 'labels' as a frozenset."""
    df = pd.read_csv(_path(data_dir, CATALOG_FILE), keep_default_na=False)
    df["allergens"] = df["allergens"].map(parse_allergens)
    df["labels"] = df["labels"].map(_split)
    return df


def load_orders(data_dir=DATA_DIR):
    return pd.read_csv(_path(data_dir, ORDERS_FILE), parse_dates=["order_date"])


def load_users(data_dir=DATA_DIR):
    df = pd.read_csv(_path(data_dir, USERS_FILE), keep_default_na=False)
    for column in ("declared_diets", "declared_allergens", "favorite_categories"):
        df[column] = df[column].map(_split)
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


@dataclass
class Villager:
    user_id: str
    diets: set = field(default_factory=set)
    allergens: set = field(default_factory=set)
    favorite_categories: set = field(default_factory=set)


@dataclass
class Dataset:
    catalog: pd.DataFrame
    orders: pd.DataFrame
    villagers: dict


def load(data_dir=None):
    """Everything the recommendation service needs, catalog indexed by product id."""
    data_dir = data_dir or DATA_DIR
    catalog = load_catalog(data_dir).set_index("id", drop=False)
    users = load_users(data_dir)
    villagers = {
        row.user_id: Villager(
            user_id=row.user_id,
            diets=set(row.declared_diets),
            allergens=set(row.declared_allergens),
            favorite_categories=set(row.favorite_categories),
        )
        for row in users.itertuples(index=False)
    }
    return Dataset(catalog=catalog, orders=load_orders(data_dir), villagers=villagers)
