"""Recommendation service state: data, safety filter, live stock, villagers' reactions.

The API (src/api.py) is a thin layer over this class, so the same logic is tested
without HTTP.
"""
import time
import uuid
from datetime import datetime, timezone

import pandas as pd

from src import data as data_module
from src.allergens import exclusion_reason
from src.features import popular_usual as pu

MAX_K = 10
DEFAULT_K = 5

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
    def __init__(self, dataset=None):
        started = time.perf_counter()
        self.dataset = dataset or data_module.load()
        self.catalog = self.dataset.catalog
        self.villagers = dict(self.dataset.villagers)
        orders = self.dataset.orders
        self.reference_date = orders["order_date"].max()
        self.history = {uid: group for uid, group in orders.groupby("user_id")}
        self.popular = pu.popular_scores(orders, "recent_buyers", self.reference_date)
        self.stock = self.catalog["stock"].to_dict()
        self.dismissed = {}          # user_id -> {(feature, product_id)}
        self.events = []             # accepted events, kept in memory (see Known limits)
        self.processed_event_ids = set()
        self._allowed_cache = {}
        self.load_seconds = round(time.perf_counter() - started, 2)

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

    def _item(self, entry):
        product = self.catalog.loc[entry["product_id"]]
        return {
            "product_id": entry["product_id"],
            "name": product["name"],
            "price_bells": int(product["price_bells"]),
            "reason": entry["reason"],
            "score": round(entry["score"], 4),
            "in_stock": self.in_stock(entry["product_id"]),
        }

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
        items = pu.rank_popular(self.popular, allowed, k, "recent_buyers")
        return {"feature": "popular", "user_id": user_id, "items": [self._item(i) for i in items]}

    def usual_products(self, user_id, k=DEFAULT_K):
        """Your usual products. Out-of-stock products stay in the list with in_stock=false,
        so the site can offer "Replace with..."."""
        self.check_k(k)
        villager = self.villager(user_id)
        history = self.history.get(user_id)
        if history is None or history.empty:
            raise ServiceError(422, "not_enough_history",
                               f"Villager {user_id} has no order yet: no usual products to show.")
        allowed = self._not_dismissed(user_id, "usual", self.allowed_products(villager))
        items = pu.rank_usual(history, allowed, k, "recency_weighted", self.reference_date)
        return {"feature": "usual", "user_id": user_id, "items": [self._item(i) for i in items]}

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
        self.history.pop(user_id, None)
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
            history = self.history.get(user_id)
            number = 1 if history is None else int(history["order_number"].max()) + 1
            date = pd.Timestamp(event.get("timestamp") or datetime.now(timezone.utc)).tz_localize(None).normalize()
            order_id = event.get("order_id") or f"O-live-{uuid.uuid4().hex[:8]}"
            rows = pd.DataFrame([
                {"order_id": order_id, "user_id": user_id, "order_number": number,
                 "order_date": date, "product_id": item["product_id"],
                 "quantity": int(item.get("quantity", 1))}
                for item in event["items"]
            ])
            self.history[user_id] = rows if history is None else pd.concat([history, rows], ignore_index=True)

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
