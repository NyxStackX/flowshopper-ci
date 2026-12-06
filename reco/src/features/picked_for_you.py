"""Feature 4: recommended for you (hybrid collaborative + content).

Suggests products the villager has NEVER bought. Two signals:
  - collaborative: item-based k-NN on "who bought what" (cosine between products);
  - content: the similarity of the "Similar products" feature, between a candidate and
    the products the villager buys most.
Only the purchase history and the catalog are used.
"""
import numpy as np
from scipy import sparse

from .similar import Similar

MODES = ("knn", "content", "weighted", "rerank")
USUAL_MIN = np.log1p(3)  


class ContentIndex:
    """Content similarity between any two products, computed lazily and cached.

    Built once and shared between models: it only depends on the catalog.
    """

    def __init__(self, catalog):
        self.sim = Similar().fit(catalog)
        self.ids = list(self.sim.products)
        self.pos = {p: i for i, p in enumerate(self.ids)}
        self.names = {p: self.sim.products[p]["name"] for p in self.ids}
        self._rows = {}

    def row(self, product_id):
        if product_id not in self._rows:
            ref = self.sim.products[product_id]
            text = self.sim._text_scores(product_id)
            row = np.zeros(len(self.ids))
            for i, cid in enumerate(self.ids):
                cand = self.sim.products[cid]
                if cid == product_id or (ref["family"] and cand["family"] == ref["family"]):
                    continue  # itself, or the same product in another size
                row[i] = self.sim._similarity(ref, cand, None if text is None else float(text[i]))
            self._rows[product_id] = row
        return self._rows[product_id]


class PopularUnseen:
    """Baseline: the island's most bought products that the villager never bought."""

    def __init__(self, n_recommendations=50):
        self.n_recommendations = n_recommendations
        self.name = "popular_unseen"

    def fit(self, train, catalog=None):
        counts = train.groupby("product_id")["order_id"].nunique().sort_values(ascending=False)
        self._ranked = list(counts.index)
        self._bought = train.groupby("user_id")["product_id"].agg(set).to_dict()
        return self

    def rank(self, user_id):
        bought = self._bought.get(user_id, set())
        out = [(p, "popular on the island") for p in self._ranked if p not in bought]
        return out[: self.n_recommendations]


class PickedForYou:
    """mode: "knn" (collaborative only), "content" (profile only),
    "weighted" (alpha * collaborative + (1 - alpha) * content),
    "rerank" (collaborative pool, re-ordered by content)."""

    def __init__(self, mode="weighted", alpha=0.7, pop_penalty=0.0, profile_size=10,
                 pool=30, n_recommendations=50, content=None, name=None):
        if mode not in MODES:
            raise ValueError(f"unknown mode: {mode}")
        self.mode, self.alpha, self.pop_penalty = mode, alpha, pop_penalty
        self.profile_size, self.pool = profile_size, pool
        self.n_recommendations = n_recommendations
        self._content = content
        self.name = name or f"picked_{mode}"

    def fit(self, train, catalog):
        self.content = self._content or ContentIndex(catalog)
        ids, pos = self.content.ids, self.content.pos
        stock = dict(zip(catalog["id"], catalog["stock"])) if "stock" in catalog else {}
        in_stock = np.array([stock.get(p, 1) > 0 for p in ids])

        pairs = (train[train["product_id"].isin(pos)]
                 .drop_duplicates(["user_id", "order_id", "product_id"])
                 .groupby(["user_id", "product_id"]).size().reset_index(name="n"))
        users = sorted(pairs["user_id"].unique())
        upos = {u: i for i, u in enumerate(users)}
        R = sparse.csr_matrix(
            (np.log1p(pairs["n"].to_numpy(float)),
             (pairs["user_id"].map(upos).to_numpy(), pairs["product_id"].map(pos).to_numpy())),
            shape=(len(users), len(ids)))
        norms = np.sqrt(np.asarray(R.multiply(R).sum(axis=0)).ravel())
        norms[norms == 0] = 1.0
        Rn = R.multiply(1.0 / norms).tocsr()
        S = (Rn.T @ Rn).toarray()
        np.fill_diagonal(S, 0.0)
        popularity = np.asarray((R > 0).sum(axis=0)).ravel() / max(len(users), 1)
        penalty = (np.maximum(popularity, 1.0 / max(len(users), 1))) ** self.pop_penalty

        self._scored = {}
        for user_id, u in upos.items():
            w = R[u].toarray().ravel()
            owned = w > 0
            cand = ~owned & in_stock
            cf = (w @ S) / penalty
            content = self._profile_content(w)
            scores = self._combine(cf, content, cand)
            order = np.argsort(-scores, kind="stable")
            picked = [i for i in order if cand[i] and scores[i] > 0][: self.n_recommendations]
            self._scored[user_id] = [(ids[i], self._reason(i, w, S)) for i in picked]
        return self

    def _profile_content(self, w):
        top = np.argsort(-w, kind="stable")[: self.profile_size]
        top = top[w[top] > 0]
        if len(top) == 0 or self.mode == "knn":
            return np.zeros(len(w))
        rows = np.vstack([self.content.row(self.content.ids[j]) for j in top])
        return (w[top, None] * rows).sum(axis=0) / w[top].sum()

    def _combine(self, cf, content, cand):
        def norm(v):
            top = v[cand].max() if cand.any() else 0.0
            return v / top if top > 0 else np.zeros_like(v)
        cfn, cn = norm(cf), norm(content)
        if self.mode == "knn":
            scores = cfn
        elif self.mode == "content":
            scores = cn
        elif self.mode == "weighted":
            scores = self.alpha * cfn + (1 - self.alpha) * cn
        else:  # rerank
            masked = np.where(cand, cf, -np.inf)
            pool = np.argsort(-masked, kind="stable")[: self.pool]
            scores = np.zeros_like(cf)
            scores[pool] = cn[pool] + 1e-6 * cfn[pool]
        return np.where(cand, scores, 0.0)

    def _reason(self, i, w, S):
        names, ids = self.content.names, self.content.ids
        collab = w * S[:, i]
        j_cf = int(np.argmax(collab))
        if self.mode == "knn":
            usual = "your usual " if w[j_cf] >= USUAL_MIN else ""
            return f"villagers who buy {usual}{names[ids[j_cf]]} also buy this"
        content = np.array([w[j] * self.content.row(ids[j])[i] if w[j] > 0 else 0.0
                            for j in np.argsort(-w, kind="stable")[: self.profile_size]])
        j_ct = int(np.argsort(-w, kind="stable")[: self.profile_size][int(np.argmax(content))]) if content.size else j_cf
        use_collab = self.mode == "knn" or (self.mode != "content" and
                                            self.alpha * collab[j_cf] >= (1 - self.alpha) * (content.max() if content.size else 0))
        if use_collab and collab[j_cf] > 0:
            usual = "your usual " if w[j_cf] >= USUAL_MIN else ""
            return f"villagers who buy {usual}{names[ids[j_cf]]} also buy this"
        return f"similar to {names[ids[j_ct]]}, which you buy"

    def rank(self, user_id):
        """[(product_id, reason)] best first. Empty when the villager has no history."""
        return self._scored.get(user_id, [])