"""Similar products (content-based). Never uses the purchase history.

Used for "You might also like..." and "Replace with..." (out of stock / allergen).
"""
import math
import re

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from ..allergens import INGESTIBLE_CATEGORIES, is_safe, respects_diets

NUTRIENTS = ["energy_kcal", "fat_g", "saturated_fat_g", "sugars_g", "salt_g", "protein_g", "fiber_g"]
GRADES = {"A": 0, "B": 1, "C": 2, "D": 3, "E": 4}

# Weighted combination (the chosen approach). Missing signals are skipped and the
# remaining weights are renormalized.
WEIGHTS_COMBINED = {"category": 0.05, "subcategory": 0.20, "text": 0.20, "labels": 0.10,
                    "price": 0.15, "nutrition": 0.15, "nutriscore": 0.10}
# Comparison approaches for the report.
WEIGHTS_CATEGORY_ONLY = {"category": 0.3, "subcategory": 0.7}
WEIGHTS_TEXT_ONLY = {"text": 1.0}

_SIZE_WORDS = re.compile(r"\b(\d+([.,]\d+)?|g|kg|ml|cl|l|pieces?|pack|of|x)\b")


def _family_key(brand, name):
    """Same brand + same name once sizes are removed = same product in another size."""
    if not isinstance(name, str):
        return None
    base = _SIZE_WORDS.sub(" ", name.lower())
    base = re.sub(r"\s+", " ", base).strip()
    return f"{str(brand).lower()}|{base}"


def _number(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _to_set(value):
    if isinstance(value, (set, frozenset)):
        return set(value)
    if isinstance(value, str) and value:
        return set(value.split("|"))
    return set()


def _text(value):
    return value if isinstance(value, str) else ""


class Similar:
    def __init__(self, n_recommendations=10, weights=None, name="similar"):
        self.n_recommendations = n_recommendations
        self.weights = dict(weights or WEIGHTS_COMBINED)
        self.name = name
        self.products = {}
        self._index = {}
        self._tfidf = None
        self._ranges = {}

    # ------------------------------------------------------------------ fit
    def fit(self, catalog):
        self.products, self._index = {}, {}
        texts = []
        columns = set(catalog.columns)
        for i, (_, row) in enumerate(catalog.iterrows()):
            pid = row["id"]
            allergens = row.get("allergens") if "allergens" in columns else None
            if isinstance(allergens, str):
                allergens = frozenset(allergens.split("|")) if allergens else None
            elif isinstance(allergens, (set, frozenset)):
                allergens = frozenset(allergens)
            else:
                allergens = None  # unknown is never treated as safe
            self.products[pid] = {
                "name": _text(row.get("name")),
                "category": row.get("category"),
                "subcategory": row.get("subcategory"),
                "labels": _to_set(row.get("labels")),
                "allergens": allergens,
                "price": _number(row.get("price_bells")),
                "unit_price": _number(row.get("unit_price_bells")),
                "basis": row.get("unit_price_basis") if isinstance(row.get("unit_price_basis"), str) else None,
                "size": _number(row.get("size")),
                "unit": row.get("unit"),
                "nutriscore": row.get("nutriscore"),
                "stock": _number(row.get("stock")),
                "nutrition": {n: _number(row.get(n)) for n in NUTRIENTS},
                "family": _family_key(row.get("brand"), row.get("name")),
            }
            texts.append(f"{_text(row.get('name'))} {_text(row.get('description'))}".strip())
            self._index[pid] = i
        self._fit_text(texts)
        self._fit_ranges()
        return self

    def _fit_text(self, texts):
        self._tfidf = None
        if not any(texts):
            return
        try:
            self._tfidf = TfidfVectorizer(stop_words="english", sublinear_tf=True).fit_transform(texts)
        except ValueError:  # empty vocabulary
            self._tfidf = None

    def _fit_ranges(self):
        """Spread of each nutrient (p5-p95) so that differences are comparable."""
        self._ranges = {}
        for n in NUTRIENTS:
            values = [p["nutrition"][n] for p in self.products.values() if p["nutrition"][n] is not None]
            if len(values) >= 2:
                spread = float(np.percentile(values, 95) - np.percentile(values, 5))
                self._ranges[n] = spread if spread > 0 else 1.0

    # ------------------------------------------------------- similarity parts
    @staticmethod
    def _jaccard(a, b):
        union = a | b
        return len(a & b) / len(union) if union else None

    @staticmethod
    def _ratio_similarity(a, b):
        if not a or not b or a <= 0 or b <= 0:
            return None
        return math.exp(-abs(math.log(a / b)))

    def _price_similarity(self, a, b):
        """Unit prices only compare on the same basis (per kg / per L / per piece)."""
        if a["unit_price"] is not None and b["unit_price"] is not None and a["basis"] and b["basis"]:
            if a["basis"] != b["basis"]:
                return None
            return self._ratio_similarity(a["unit_price"], b["unit_price"])
        if a["basis"] is None and b["basis"] is None:  # no unit price at all: raw price
            return self._ratio_similarity(a["price"], b["price"])
        return None

    def _nutrition_similarity(self, a, b):
        diffs = []
        for n, spread in self._ranges.items():
            x, y = a["nutrition"][n], b["nutrition"][n]
            if x is not None and y is not None:
                diffs.append(1 - min(abs(x - y) / spread, 1.0))
        return sum(diffs) / len(diffs) if diffs else None

    @staticmethod
    def _nutriscore_similarity(a, b):
        if a not in GRADES or b not in GRADES:
            return None
        return 1 - abs(GRADES[a] - GRADES[b]) / 4

    def _text_scores(self, pid):
        if self._tfidf is None:
            return None
        i = self._index[pid]
        return (self._tfidf @ self._tfidf[i].T).toarray().ravel()

    def _similarity(self, a, b, text_score):
        parts = {
            "category": float(a["category"] == b["category"]) if a["category"] and b["category"] else None,
            "subcategory": float(a["subcategory"] == b["subcategory"]) if a["subcategory"] and b["subcategory"] else None,
            "text": text_score,
            "labels": self._jaccard(a["labels"], b["labels"]),
            "price": self._price_similarity(a, b),
            "nutrition": self._nutrition_similarity(a, b),
            "nutriscore": self._nutriscore_similarity(a["nutriscore"], b["nutriscore"]),
        }
        used = {k: v for k, v in parts.items() if v is not None and self.weights.get(k, 0) > 0}
        total = sum(self.weights[k] for k in used)
        return sum(self.weights[k] * v for k, v in used.items()) / total if total else 0.0

    # ------------------------------------------------------------- explanation
    def _reason(self, a, b):
        parts = []
        if a["subcategory"] and a["subcategory"] == b["subcategory"]:
            parts.append(f"same kind of product ({a['subcategory']})")
        elif a["category"] and a["category"] == b["category"]:
            parts.append(f"same aisle ({a['category']})")
        shared = sorted(a["labels"] & b["labels"])
        if shared:
            parts.append("both " + ", ".join(s.replace("_", " ") for s in shared))
        if a["unit_price"] and b["unit_price"] and a["basis"] and a["basis"] == b["basis"]:
            change = (b["unit_price"] - a["unit_price"]) / a["unit_price"]
            if change <= -0.05:
                parts.append(f"cheaper ({change:.0%} {a['basis']})")
            elif change >= 0.05:
                parts.append(f"pricier (+{change:.0%} {a['basis']})")
            else:
                parts.append("about the same price")
        ga, gb = a["nutriscore"], b["nutriscore"]
        if ga in GRADES and gb in GRADES:
            if ga == gb:
                parts.append(f"same Nutri-Score {gb}")
            elif GRADES[gb] < GRADES[ga]:
                parts.append(f"better Nutri-Score ({gb} instead of {ga})")
            else:
                parts.append(f"lower Nutri-Score ({gb} instead of {ga})")
        if not parts:
            return "close to the product you are looking at"
        text = ", ".join(parts)
        return text[0].upper() + text[1:]

    # ------------------------------------------------------------------- rank
    def rank(self, product_id, declared_allergens=None, declared_diets=None):
        """Top suggestions for a product, as a list of (product_id, reason).

        - the product itself and its other sizes are never suggested;
        - out-of-stock products (stock == 0) are never suggested;
        - declared allergens / diets are respected (unknown allergens are NOT safe).
        """
        if product_id not in self.products:
            return []
        ref = self.products[product_id]
        text_scores = self._text_scores(product_id)
        ids = list(self.products)
        ranked = []
        for cid in ids:
            if cid == product_id:
                continue
            cand = self.products[cid]
            if ref["family"] and cand["family"] == ref["family"]:
                continue
            if cand["stock"] is not None and cand["stock"] <= 0:
                continue
            if declared_allergens and not is_safe(cand["allergens"], declared_allergens):
                continue
            if declared_diets and not respects_diets(cand["category"], cand["labels"], declared_diets):
                continue
            text_score = float(text_scores[self._index[cid]]) if text_scores is not None else None
            score = self._similarity(ref, cand, text_score)
            if score > 0:
                ranked.append((cid, score))
        ranked.sort(key=lambda item: (-item[1], item[0]))
        return [(cid, self._reason(ref, self.products[cid])) for cid, _ in ranked[: self.n_recommendations]]