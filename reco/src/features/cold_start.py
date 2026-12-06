"""Feature 5: cold start (stated preferences + popularity fallback).

A new villager has no history. We use ONLY what they stated (favorite categories, taken from
users.csv or sent by the site) and the island's popularity. As orders accumulate, the
villager's own history takes over progressively:

    weight of the history = n_orders / (n_orders + history_weight_c)

Nothing is ever guessed: stated preferences are never inferred from purchases.
Allergens and diets are applied by recommend(), like for every feature.
"""
import numpy as np


class GlobalPopular:
    """Baseline: the island's most bought products, for everybody."""

    def __init__(self, n_recommendations=50):
        self.n_recommendations = n_recommendations
        self.name = "popular_island"

    def fit(self, train, catalog=None, users=None, history=None):
        counts = train.groupby("product_id").size().sort_values(ascending=False)
        self._ranked = list(counts.index)[: self.n_recommendations]
        return self

    def rank(self, user_id):
        return [(p, "popular on the island") for p in self._ranked]


class ColdStart:
    def __init__(self, half_life=5, history_weight_c=2.0, hard_switch_at=None,
                 use_preferences=True, n_recommendations=50, name="cold_start"):
        self.half_life = half_life
        self.c = history_weight_c
        self.hard_switch_at = hard_switch_at   # None = smooth blend, N = history only from N orders
        self.use_preferences = use_preferences
        self.n_recommendations = n_recommendations
        self.name = name

    # ------------------------------------------------------------------ fit
    def fit(self, train, catalog, users=None, history=None):
        """train: island-wide popularity. history: the orders known for each villager
        (defaults to train; the evaluation passes a truncated one to simulate new villagers)."""
        history = train if history is None else history
        self._ids = list(catalog["id"])
        pos = {p: i for i, p in enumerate(self._ids)}
        self._names = dict(zip(catalog["id"], catalog["name"]))
        self._category = dict(zip(catalog["id"], catalog["category"]))
        self._subcategory = dict(zip(catalog["id"], catalog["subcategory"]))
        stock = dict(zip(catalog["id"], catalog["stock"])) if "stock" in catalog else {}
        self._in_stock = np.array([stock.get(p, 1) > 0 for p in self._ids])

        counts = train.groupby("product_id").size()
        pop = np.zeros(len(self._ids))
        for p, c in counts.items():
            if p in pos:
                pop[pos[p]] = c
        self._pop = pop / pop.max() if pop.max() > 0 else pop

        self._favorites = {}
        if users is not None and self.use_preferences:
            self._favorites = dict(zip(users["user_id"], users["favorite_categories"]))

        self._history = {}
        h = (history[history["product_id"].isin(pos)]
             .drop_duplicates(["user_id", "order_number", "product_id"]))
        for user_id, g in h.groupby("user_id"):
            last = g["order_number"].max()
            n_orders = g["order_number"].nunique()
            ago = last - g["order_number"].to_numpy()
            weight = 0.5 ** (ago / self.half_life)
            vec = np.zeros(len(self._ids))
            cnt = np.zeros(len(self._ids))
            for p, w in zip(g["product_id"], weight):
                vec[pos[p]] += w
                cnt[pos[p]] += 1
            self._history[user_id] = (n_orders, vec / vec.max(), cnt)
        return self

    # ----------------------------------------------------------------- rank
    def history_weight(self, n_orders):
        if self.hard_switch_at is not None:
            return 1.0 if n_orders >= self.hard_switch_at else 0.0
        return n_orders / (n_orders + self.c) if n_orders else 0.0

    def rank(self, user_id, favorites=None):
        """[(product_id, reason)] best first.

        favorites: categories stated by the villager (the site sends them for a brand-new
        account). Defaults to the ones in users.csv.
        """
        if favorites is None:
            favorites = self._favorites.get(user_id, frozenset())
        n_orders, hist, cnt = self._history.get(user_id, (0, None, None))
        w = self.history_weight(n_orders)

        liked = np.array([self._category[p] in favorites or self._subcategory[p] in favorites
                          for p in self._ids]) if favorites else np.zeros(len(self._ids), bool)
        pref = (self._pop + liked.astype(float)) / 2.0
        score = (1 - w) * pref
        if hist is not None:
            score = score + w * hist
        score = np.where(self._in_stock, score, 0.0)

        order = np.argsort(-score, kind="stable")[: self.n_recommendations]
        out = []
        for i in order:
            if score[i] <= 0:
                break
            p = self._ids[i]
            if hist is not None and w >= 0.5 and cnt[i] > 0:
                m = min(10, n_orders)
                reason = f"you bought it in {int(min(cnt[i], m))} of your {n_orders} orders"
            elif liked[i]:
                label = self._subcategory[p] if self._subcategory[p] in favorites else self._category[p]
                reason = f"popular on the island, in {label}, which you said you like"
            else:
                reason = "popular on the island"
            out.append((p, reason))
        return out