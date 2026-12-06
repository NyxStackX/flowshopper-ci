"""Recommendation service state: models, safety filter, live stock, villagers' reactions.

The API (src/api.py) is a thin layer over this class, so the same logic is tested
without HTTP.
"""
import logging
import time

import pandas as pd

from src import data as data_module
from src.allergens import exclusion_reason
from src.features.buy_again import BuyAgain
from src.features.cold_start import ColdStart
from src.features.picked_for_you import ContentIndex, PickedForYou
from src.features.popular_usual import Popular, Usual

log = logging.getLogger(__name__)

MAX_K = 10
DEFAULT_K = 5
# "Buy it again" stays quiet below this probability (see docs/MODEL_COMPARISON.md)
BUY_AGAIN_MIN_PROBA = 0.7

FEATURES = ("popular", "usual", "buy_again", "similar", "picked_for_you", "cold_start", "search")
EVENT_TYPES = (
    "recommendation_shown",
    "recommendation_clicked",
    "recommendation_dismissed",
    "added_to_cart",
    "order_confirmed",
)


class ServiceError(Exception):
    """Explicit failure, with a machine code and a reason the site can show or log."""

    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


class RecommendationService:
    def __init__(self, dataset=None, buy_again=True, content_features=True):
        started = time.perf_counter()
        self.dataset = dataset or data_module.load()
        self.catalog = self.dataset.catalog
        self.villagers = dict(self.dataset.villagers)
        orders = self.dataset.orders
        self.popular = Popular("buyers", window_days=30).fit(orders)
        self.usual = Usual(half_life=5).fit(orders)
        self.buy_again = None
        if buy_again:
            self.buy_again = BuyAgain("hgb", min_proba=BUY_AGAIN_MIN_PROBA).fit(
                orders, self.catalog.reset_index(drop=True))
        # Similar products, picked for you and cold start (content-based, see DECISIONS.md).
        self.similar = self.picked_for_you = self.cold_start = None
        if content_features:
            self._fit_content_features(orders)
        self.stock = self.catalog["stock"].to_dict()
        self.dismissed = {}          # user_id -> {(feature, product_id)}
        self.events = []             # accepted events, kept in memory (see Known limits)
        self.processed_event_ids = set()
        self._allowed_cache = {}
        self.load_seconds = round(time.perf_counter() - started, 2)

    def _fit_content_features(self, orders):
        catalog = self.catalog.reset_index(drop=True)
        users = pd.DataFrame({
            "user_id": list(self.villagers),
            "favorite_categories": [frozenset(v.favorite_categories) for v in self.villagers.values()],
        })
        try:
            content = ContentIndex(catalog)
            self.similar = content.sim
            self.picked_for_you = PickedForYou(mode="knn", content=content, name="item_knn").fit(orders, catalog)
            self.cold_start = ColdStart(half_life=5, history_weight_c=2.0, use_preferences=True).fit(
                orders, catalog, users=users)
        except Exception:  # a feature that cannot load must not stop the others
            log.exception("Content-based features could not be loaded")
            self.similar = self.picked_for_you = self.cold_start = None

    # ------------------------------------------------------------ helpers

    def villager(self, user_id):
        if user_id not in self.villagers:
            raise ServiceError(404, "unknown_villager",
                               f"No villager with id {user_id}. Create it first with POST /v1/villagers.")
        return self.villagers[user_id]

    def allowed_products(self, villager):
        key = (frozenset(villager.allergens), frozenset(villager.diets))
        if key not in self._allowed_cache:
            allowed = {
                pid for pid, product in self.catalog.iterrows()
                if exclusion_reason(product, villager) is None
            }
            self._allowed_cache[key] = allowed
        return self._allowed_cache[key]

    def in_stock(self, product_id):
        return self.stock.get(product_id, 0) > 0

    def _not_dismissed(self, user_id, feature, product_ids):
        dismissed = self.dismissed.get(user_id, set())
        return {pid for pid in product_ids if (feature, pid) not in dismissed}

    def _item(self, product_id, reason):
        product = self.catalog.loc[product_id]
        return {
            "product_id": product_id,
            "name": product["name"],
            "price_bells": int(product["price_bells"]),
            "reason": reason[:1].upper() + reason[1:],
            "in_stock": self.in_stock(product_id),
        }

    def _top(self, ranking, allowed, k):
        """First k (product_id, reason) of a model ranking that are allowed."""
        items = []
        for product_id, reason in ranking:
            if product_id in allowed:
                items.append(self._item(product_id, reason))
                if len(items) == k:
                    break
        return items

    @staticmethod
    def check_k(k):
        if not isinstance(k, int) or not 1 <= k <= MAX_K:
            raise ServiceError(400, "invalid_parameter", f"k must be an integer between 1 and {MAX_K}.")

    # ------------------------------------------------------------ feature 1

    def popular_products(self, user_id=None, k=DEFAULT_K):
        """Popular on the island. Not personalized: works without the personalization consent.
        When user_id is given, it is only used to apply the villager's declared allergens and diets."""
        self.check_k(k)
        allowed = {pid for pid in self.catalog.index if self.in_stock(pid)}
        if user_id is not None:
            allowed &= self.allowed_products(self.villager(user_id))
            allowed = self._not_dismissed(user_id, "popular", allowed)
        items = self._top(self.popular.rank(user_id), allowed, k)
        return {"feature": "popular", "user_id": user_id, "items": items}

    def usual_products(self, user_id, k=DEFAULT_K):
        """Your usual products. Out-of-stock products stay in the list with in_stock=false,
        so the site can offer "Replace with..."."""
        self.check_k(k)
        villager = self.villager(user_id)
        ranking = self.usual.rank(user_id)
        if not ranking:
            raise ServiceError(422, "not_enough_history",
                               f"Villager {user_id} has no order yet: no usual products to show.")
        allowed = self._not_dismissed(user_id, "usual", self.allowed_products(villager))
        return {"feature": "usual", "user_id": user_id, "items": self._top(ranking, allowed, k)}

    # ------------------------------------------------------------ feature 2

    def buy_again_products(self, user_id, k=DEFAULT_K):
        """Don't forget: products likely to be in the next order. Below the confidence
        threshold nothing is suggested, and the list can be shorter than k, or empty."""
        self.check_k(k)
        villager = self.villager(user_id)
        if self.buy_again is None:
            raise ServiceError(503, "feature_unavailable", "Buy it again is not loaded on this service.")
        if not self.usual.rank(user_id):
            raise ServiceError(422, "not_enough_history",
                               f"Villager {user_id} has no order yet: nothing to buy again.")
        if not self.buy_again.scored(user_id):
            raise ServiceError(422, "model_not_trained_for_villager",
                               f"Villager {user_id} ordered after the model was trained: "
                               "buy it again will be available after the next training.")
        allowed = self._not_dismissed(user_id, "buy_again", self.allowed_products(villager))
        allowed = {pid for pid in allowed if self.in_stock(pid)}
        items = self._top(self.buy_again.rank(user_id), allowed, k)
        return {"feature": "buy_again", "user_id": user_id, "items": items}

    # ------------------------------------------------------------ features 3 to 5

    def _unavailable(self, model, name):
        if model is None:
            raise ServiceError(503, "feature_unavailable", f"{name} is not loaded on this service.")

    def similar_products(self, product_id, user_id=None, k=DEFAULT_K):
        """Similar products, or replacements for a product the villager cannot take.
        The product itself and its other sizes are never suggested."""
        self.check_k(k)
        self._unavailable(self.similar, "Similar products")
        if product_id not in self.catalog.index:
            raise ServiceError(404, "unknown_product", f"No product with id {product_id}.")
        allowed = set(self.catalog.index)
        allergens, diets = frozenset(), frozenset()
        if user_id is not None:
            villager = self.villager(user_id)
            allowed = self._not_dismissed(user_id, "similar", self.allowed_products(villager))
            allergens, diets = frozenset(villager.allergens), frozenset(villager.diets)
        allowed = {pid for pid in allowed if self.in_stock(pid)}
        ranking = self.similar.rank(product_id, declared_allergens=allergens, declared_diets=diets)
        return {"feature": "similar", "product_id": product_id, "user_id": user_id,
                "items": self._top(ranking, allowed, k)}

    def picked_for_you_products(self, user_id, k=DEFAULT_K):
        """Picked for you: products the villager has not bought yet, close to what they buy."""
        self.check_k(k)
        villager = self.villager(user_id)
        self._unavailable(self.picked_for_you, "Picked for you")
        if not self.usual.rank(user_id):
            raise ServiceError(422, "not_enough_history",
                               f"Villager {user_id} has no order yet: use cold_start instead.")
        allowed = self._not_dismissed(user_id, "picked_for_you", self.allowed_products(villager))
        allowed = {pid for pid in allowed if self.in_stock(pid)}
        items = self._top(self.picked_for_you.rank(user_id), allowed, k)
        return {"feature": "picked_for_you", "user_id": user_id, "items": items}

    def cold_start_products(self, user_id, k=DEFAULT_K):
        """First suggestions for a villager with little or no history, from the aisles they
        said they like and the island's popularity."""
        self.check_k(k)
        villager = self.villager(user_id)
        self._unavailable(self.cold_start, "Cold start")
        allowed = self._not_dismissed(user_id, "cold_start", self.allowed_products(villager))
        allowed = {pid for pid in allowed if self.in_stock(pid)}
        ranking = self.cold_start.rank(user_id, favorites=frozenset(villager.favorite_categories))
        return {"feature": "cold_start", "user_id": user_id, "items": self._top(ranking, allowed, k)}

    # ------------------------------------------------------------ villagers

    def upsert_villager(self, user_id, diets, allergens, favorite_categories):
        """Create a new villager or replace their declared preferences (only what they state)."""
        created = user_id not in self.villagers
        self.villagers[user_id] = data_module.Villager(
            user_id=user_id,
            diets=set(diets),
            allergens=set(allergens),
            favorite_categories=set(favorite_categories),
        )
        return {"user_id": user_id, "created": created}

    def erase_villager(self, user_id):
        """Erase everything the service holds about a villager (right to erasure)."""
        self.villager(user_id)
        del self.villagers[user_id]
        self.usual._history.pop(user_id, None)
        if self.buy_again is not None:
            self.buy_again._scored.pop(user_id, None)
        self.dismissed.pop(user_id, None)
        before = len(self.events)
        self.events = [event for event in self.events if event["user_id"] != user_id]
        return {"user_id": user_id, "erased": True, "events_erased": before - len(self.events)}

    # ------------------------------------------------------------ stock

    def update_stock(self, product_id, stock):
        if product_id not in self.catalog.index:
            raise ServiceError(404, "unknown_product", f"No product with id {product_id}.")
        self.stock[product_id] = stock
        return {"product_id": product_id, "stock": stock, "in_stock": stock > 0}

    # ------------------------------------------------------------ events

    def _validate_event(self, event):
        if event.get("type") not in EVENT_TYPES:
            return f"type must be one of {', '.join(EVENT_TYPES)}"
        if event.get("user_id") not in self.villagers:
            return "unknown user_id"
        if event["type"] == "order_confirmed":
            items = event.get("items") or []
            if not items:
                return "order_confirmed needs a non-empty items list"
            if any(item.get("product_id") not in self.catalog.index for item in items):
                return "unknown product_id in items"
            return None
        if event.get("product_id") not in self.catalog.index:
            return "unknown product_id"
        if event["type"].startswith("recommendation_") and event.get("feature") not in FEATURES:
            return f"feature must be one of {', '.join(FEATURES)}"
        return None

    def _apply_event(self, event):
        user_id = event["user_id"]
        if event["type"] == "recommendation_dismissed":
            self.dismissed.setdefault(user_id, set()).add((event["feature"], event["product_id"]))
        elif event["type"] == "order_confirmed":
            basket = [item["product_id"] for item in event["items"]]
            self.usual._history.setdefault(user_id, []).append(basket)

    def ingest_events(self, events):
        """Batch of events from the site. Each one is accepted, rejected (with its reason)
        or ignored as a duplicate (same event_id already processed)."""
        accepted, duplicates, rejected = 0, 0, []
        for index, event in enumerate(events):
            event_id = event.get("event_id")
            if not event_id:
                rejected.append({"index": index, "event_id": None, "reason": "missing event_id"})
                continue
            if event_id in self.processed_event_ids:
                duplicates += 1
                continue
            reason = self._validate_event(event)
            if reason:
                rejected.append({"index": index, "event_id": event_id, "reason": reason})
                continue
            self._apply_event(event)
            self.processed_event_ids.add(event_id)
            self.events.append(event)
            accepted += 1
        return {"accepted": accepted, "duplicates": duplicates, "rejected": rejected}
