# DECISIONS.md

Newest first. One entry per decision.

## 2026-11-25 - Recommendation API format

1. **Context**: the Web team needs a stable format to build the store and its mock before the five features are ready.
2. **Positions**: the AI team proposes one route per feature, short lists (5 items by default, 10 at most), a reason on every item, a single error format with a machine code, and an `in_stock` flag. Web team position: to be confirmed at the follow-up.
3. **Decision**: format of CONTRACT.md section 5, proposed by the AI team. Out-of-stock products are removed from "Popular" (nothing to buy) but kept, flagged, in "Your usual products" (the site can offer "Replace with...").
4. **Impact**: the Web team can build on `mocks/reco-mock` now. The AI team adds the other features in the same format.
5. **Contract change**: 0.2.0.

## 2026-11-25 - Empty allergen field means unknown

1. **Context**: 603 of the 896 products have an empty allergen field. The catalog does not tell "no allergen" from "unknown", and the subject requires that an unknown allergen field is never treated as safe.
2. **Positions**: treating empty as "no allergen" keeps more products (all household products have an empty field), but could show a product with an allergen to an allergic villager. Treating empty as "unknown" is safe, but removes these products for villagers who declared an allergy.
3. **Decision**: empty means unknown. For a villager who declared at least one allergen, a product with an unknown field is never recommended. For a villager who declared none, nothing is filtered. Proposed by the AI team. Open question for the Web team: should non-food products (Household, Personal Care) be handled differently?
4. **Impact**: the 137 villagers who declared an allergen get shorter usual lists. Tested in `reco/tests/test_allergens.py`.
5. **Contract change**: 0.2.0 (section 5).

## 2026-11-25 - Definitions of "popular" and "usual"

1. **Context**: this feature is the baseline every other feature is compared to, so its definition has to be measured.
2. **Positions**: popular by number of purchases, by number of different villagers, or by villagers over the last 30 days; usual by total frequency, by presence in the last 10 orders, or by a frequency weighted by recency.
3. **Decision**: popular = different villagers over the last 30 days (best NDCG@5 of the three: 0.175). Usual = frequency weighted by recency, half-life 30 days (best NDCG@5: 0.772, against 0.744 for plain frequency). The reason shown stays simple: "In 8 of your last 10 orders". Measures in `reco/docs/MODEL_COMPARISON.md`.
4. **Impact**: these two lists are the baseline of "Buy it again" and "Picked for you".
5. **Contract change**: none.

## 2026-11-25 - Provisional evaluation protocol

1. **Context**: the subject says the evaluation protocol is detailed in the provided resources, but the resources only contain the three CSV files. The AI team needed a protocol to start measuring.
2. **Positions**: wait for the official protocol, or start with a standard one and align later.
3. **Decision**: provisional protocol: the last order of each villager is held out, everything before it is used for training, k = 5, metrics Precision@5, Recall@5, NDCG@5, hit rate and catalog coverage. Question asked to the pedagogical team at the follow-up. Decided by the AI team.
4. **Impact**: all results will be measured again if the official protocol differs. The code is in `reco/src/evaluate.py`, so only the split function would change.
5. **Contract change**: none.

## 2026-11-25 - Provided data is not committed

1. **Context**: the purchase history is about 15 MB, and the continuous integration must run without it.
2. **Positions**: commit the CSV files, or copy them on each machine.
3. **Decision**: the CSV files are copied into `reco/data/` on each machine (ignored by Git). Tests use a small fictitious dataset (`reco/tests/conftest.py`), so the continuous integration does not need the real data.
4. **Impact**: one more installation step, documented in the README.
5. **Contract change**: none.
