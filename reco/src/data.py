"""Loading of the provided CSV files (catalog, purchase history, villagers).

The data folder comes from the FLOWSHOPPER_DATA_DIR environment variable,
and defaults to reco/data/ so the project runs without editing the code.
"""
import os
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd

DEFAULT_DATA_DIR = Path(__file__).resolve().parent.parent / "data"

CATALOG_FILE = "flowshopper_catalog.csv"
ORDERS_FILE = "flowshopper_orders.csv"
USERS_FILE = "flowshopper_users.csv"


def data_dir():
    return Path(os.environ.get("FLOWSHOPPER_DATA_DIR", DEFAULT_DATA_DIR))


def split_list(value):
    """'eggs|gluten|milk' -> {'eggs', 'gluten', 'milk'}; empty or missing -> empty set."""
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return set()
    return {part.strip() for part in str(value).split("|") if part.strip()}


def parse_allergens(value):
    """Allergens of a product.

    Returns a set of allergens, or None when the field is empty: the catalog
    does not tell "no allergen" from "unknown", so an empty field is unknown
    and is never treated as safe (see DECISIONS.md).
    """
    allergens = split_list(value)
    return allergens if allergens else None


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

    def product(self, product_id):
        return self.catalog.loc[product_id]


class DataError(Exception):
    """Explicit failure when the provided data cannot be loaded."""


def load(directory=None):
    directory = Path(directory) if directory else data_dir()
    paths = {name: directory / name for name in (CATALOG_FILE, ORDERS_FILE, USERS_FILE)}
    missing = [name for name, path in paths.items() if not path.exists()]
    if missing:
        raise DataError(
            f"Missing data file(s) in {directory}: {', '.join(missing)}. "
            "Copy the provided CSV files there or set FLOWSHOPPER_DATA_DIR."
        )

    catalog = pd.read_csv(paths[CATALOG_FILE], keep_default_na=False)
    catalog["allergen_set"] = catalog["allergens"].map(parse_allergens)
    catalog["label_set"] = catalog["labels"].map(split_list)
    catalog = catalog.set_index("id", drop=False)

    orders = pd.read_csv(paths[ORDERS_FILE], parse_dates=["order_date"])

    users = pd.read_csv(paths[USERS_FILE], keep_default_na=False)
    villagers = {
        row.user_id: Villager(
            user_id=row.user_id,
            diets=split_list(row.declared_diets),
            allergens=split_list(row.declared_allergens),
            favorite_categories=split_list(row.favorite_categories),
        )
        for row in users.itertuples(index=False)
    }
    return Dataset(catalog=catalog, orders=orders, villagers=villagers)
