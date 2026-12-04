import math

class Similar:
    WEIGHTS = {
        "category": 0.25,
        "subcategory": 0.25,
        "labels": 0.20,
        "price": 0.10,
        "size": 0.10,
        "nutriscore": 0.10,
    }

    def __init__(self, n_recommendations=10):
        self.n_recommendations = n_recommendations
        self.name = "similar"
        self.products = {}

    @staticmethod
    def _to_set(value):
        if isinstance(value, (set, frozenset)):
            return set(value)
        if isinstance(value, str) and value:
            return set(value.split("|"))
        return set()

    @staticmethod
    def _valid_number(value):
        try:
            number = float(value)
            if math.isfinite(number):
                return number
        except (TypeError, ValueError):
            pass
        return None

    def fit(self, catalog):
        self.products = {}

        for _, row in catalog.iterrows():
            product_id = row["id"]

            self.products[product_id] = {
                "category": row.get("category"),
                "subcategory": row.get("subcategory"),
                "labels": self._to_set(row.get("labels")),
                "price": self._valid_number(row.get("price_bells")),
                "size": self._valid_number(row.get("size")),
                "unit": row.get("unit"),
                "nutriscore": row.get("nutriscore"),
            }

        return self

    @staticmethod
    def _jaccard(set_a, set_b):
        union = set_a | set_b
        if not union:
            return None
        return len(set_a & set_b) / len(union)

    @staticmethod
    def _numeric_similarity(value_a, value_b):
        if not value_a or not value_b or value_a <= 0 or value_b <= 0:
            return None
        return math.exp(-abs(math.log(value_a / value_b)))

    @staticmethod
    def _nutriscore_similarity(score_a, score_b):
        grades = {"A": 0, "B": 1, "C": 2, "D": 3, "E": 4}

        if score_a not in grades or score_b not in grades:
            return None

        return 1 - abs(grades[score_a] - grades[score_b]) / 4

    def _similarity(self, product_a, product_b):
        scores = {
            "category": (
                float(product_a["category"] == product_b["category"])
                if product_a["category"] and product_b["category"]
                else None
            ),
            "subcategory": (
                float(product_a["subcategory"] == product_b["subcategory"])
                if product_a["subcategory"] and product_b["subcategory"]
                else None
            ),
            "labels": self._jaccard(
                product_a["labels"], product_b["labels"]
            ),
            "price": self._numeric_similarity(
                product_a["price"], product_b["price"]
            ),
            "size": (
                self._numeric_similarity(
                    product_a["size"], product_b["size"]
                )
                if product_a["unit"] == product_b["unit"]
                else None
            ),
            "nutriscore": self._nutriscore_similarity(
                product_a["nutriscore"], product_b["nutriscore"]
            ),
        }

        available_weight = sum(
            self.WEIGHTS[key]
            for key, value in scores.items()
            if value is not None
        )

        if available_weight == 0:
            return 0.0

        return sum(
            self.WEIGHTS[key] * value
            for key, value in scores.items()
            if value is not None
        ) / available_weight

    def rank(self, product_id):
        if product_id not in self.products:
            return []

        selected = self.products[product_id]
        ranked = []

        for candidate_id, candidate in self.products.items():
            if candidate_id == product_id:
                continue

            score = self._similarity(selected, candidate)

            if score <= 0:
                continue

            ranked.append((
                candidate_id,
                score,
                f"similarity score: {score:.2f}"
            ))

        ranked.sort(key=lambda item: (-item[1], item[0]))

        return [
            (product_id, reason)
            for product_id, _, reason
            in ranked[:self.n_recommendations]
        ]
