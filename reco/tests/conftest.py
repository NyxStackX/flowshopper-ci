"""Small fictitious dataset written to a temporary folder, so the tests do not
depend on the provided CSV files."""
import pandas as pd
import pytest

from src import data

CATALOG_COLUMNS = [
    "id", "name", "brand", "category", "subcategory", "description", "size", "unit",
    "price_bells", "unit_price_bells", "unit_price_basis", "labels", "allergens", "stock",
    "energy_kcal", "fat_g", "saturated_fat_g", "sugars_g", "salt_g", "protein_g", "fiber_g",
    "nutriscore",
]

PRODUCTS = [
    # id, name, category, labels, allergens, stock
    ("P-BREAD", "Baguette", "Food", "vegan", "gluten", 10),
    ("P-MILK", "Milk 1 L", "Food", "vegetarian", "milk", 10),
    ("P-APPLE", "Apples 1 kg", "Food", "vegan", "", 10),          # allergens unknown
    ("P-RICE", "Rice drink 1 L", "Beverages", "vegan|gluten_free", "nuts", 10),
    ("P-SOAP", "Dish soap", "Household", "", "", 10),               # allergens unknown
    ("P-HAM", "Ham 4 slices", "Food", "", "celery", 0),             # out of stock
]

ORDERS = [
    # order_id, user_id, order_number, order_date, product_id
    ("O-1", "V-A", 1, "2026-09-01", "P-BREAD"),
    ("O-1", "V-A", 1, "2026-09-01", "P-MILK"),
    ("O-2", "V-A", 2, "2026-10-01", "P-BREAD"),
    ("O-2", "V-A", 2, "2026-10-01", "P-HAM"),
    ("O-3", "V-A", 3, "2026-10-20", "P-BREAD"),
    ("O-3", "V-A", 3, "2026-10-20", "P-SOAP"),
    ("O-4", "V-B", 1, "2026-10-15", "P-MILK"),
    ("O-4", "V-B", 1, "2026-10-15", "P-BREAD"),
    ("O-5", "V-C", 1, "2026-10-25", "P-MILK"),
    ("O-5", "V-C", 1, "2026-10-25", "P-APPLE"),
    ("O-6", "V-C", 2, "2026-10-30", "P-RICE"),
]

USERS = [
    ("V-A", "", "", "Bakery"),
    ("V-B", "", "milk", ""),
    ("V-C", "vegan", "", ""),
]


def data_dir_for(tmp_path):
    """Write the small dataset to tmp_path (once) and return the folder."""
    if (tmp_path / data.CATALOG_FILE).exists():
        return tmp_path
    catalog = pd.DataFrame(
        [
            {**{column: 0 for column in CATALOG_COLUMNS},
             "id": pid, "name": name, "brand": "Test", "category": category, "subcategory": "Test",
             "description": "", "size": 1, "unit": "piece", "price_bells": 100,
             "unit_price_bells": 100.0, "unit_price_basis": "per piece", "labels": labels,
             "allergens": allergens, "stock": stock, "nutriscore": "A"}
            for pid, name, category, labels, allergens, stock in PRODUCTS
        ],
        columns=CATALOG_COLUMNS,
    )
    catalog.to_csv(tmp_path / data.CATALOG_FILE, index=False)
    pd.DataFrame(
        [{"order_id": o, "user_id": u, "order_number": n, "order_date": d, "product_id": p, "quantity": 1}
         for o, u, n, d, p in ORDERS]
    ).to_csv(tmp_path / data.ORDERS_FILE, index=False)
    pd.DataFrame(
        USERS, columns=["user_id", "declared_diets", "declared_allergens", "favorite_categories"]
    ).to_csv(tmp_path / data.USERS_FILE, index=False)
    return tmp_path


@pytest.fixture
def data_dir(tmp_path):
    return data_dir_for(tmp_path)


@pytest.fixture
def dataset(data_dir):
    return data.load(data_dir)


@pytest.fixture
def rich_dataset(tmp_path):
    """30 villagers x 12 orders with regular habits, enough to train "buy it again"."""
    import random

    rng = random.Random(0)
    catalog_dir = tmp_path / "rich"
    catalog_dir.mkdir()
    rows, users = [], []
    start = pd.Timestamp("2026-01-05")
    for u in range(30):
        user_id = f"V-R{u:02d}"
        users.append((user_id, "", "milk" if u == 0 else "", ""))
        for n in range(1, 13):
            basket = {"P-BREAD"}
            if n % 2 == 0:
                basket.add("P-MILK")
            for pid in ("P-APPLE", "P-RICE", "P-SOAP"):
                if rng.random() < 0.3:
                    basket.add(pid)
            date = (start + pd.Timedelta(days=7 * n)).strftime("%Y-%m-%d")
            rows += [(f"O-{u}-{n}", user_id, n, date, pid) for pid in sorted(basket)]
    catalog = pd.read_csv(data_dir_for(tmp_path) / data.CATALOG_FILE, keep_default_na=False)
    catalog.to_csv(catalog_dir / data.CATALOG_FILE, index=False)
    pd.DataFrame(
        [{"order_id": o, "user_id": u, "order_number": n, "order_date": d, "product_id": p, "quantity": 1}
         for o, u, n, d, p in rows]
    ).to_csv(catalog_dir / data.ORDERS_FILE, index=False)
    pd.DataFrame(
        users, columns=["user_id", "declared_diets", "declared_allergens", "favorite_categories"]
    ).to_csv(catalog_dir / data.USERS_FILE, index=False)
    return data.load(catalog_dir)
