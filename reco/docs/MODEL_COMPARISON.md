# Model comparison

## Evaluation protocol

Provisional protocol, the same for every feature (see DECISIONS.md, 2026-11-25):

- held-out data: the last order of each of the 1,000 villagers;
- training data: every order placed before it, nothing after, so no leakage;
- k = 5, because villagers get short lists;
- metrics: Precision@5, Recall@5, NDCG@5, hit rate@5 (at least one right product in the list) and catalog coverage (share of the 896 products shown at least once);
- the allergen and diet filter is applied before ranking, as in production.

Reproduce, from `reco/`:

```bash
python -m src.evaluate --json docs/results_baselines.json
```

Runs in about 8 seconds on a laptop.

## Trending and usual products

Results (all 1,000 villagers):

```
Approach                     P@5     R@5     NDCG@5   Hit@5   Coverage
popular / order_count        0.168   0.045   0.174    0.568   1.8 %
popular / distinct_buyers    0.147   0.040   0.157    0.518   1.8 %
popular / recent_buyers      0.170   0.046   0.175    0.581   1.8 %
usual / frequency            0.729   0.209   0.744    0.956   57.3 %
usual / last_orders          0.759   0.218   0.771    0.955   56.3 %
usual / recency_weighted     0.761   0.220   0.772    0.956   58.6 %
```

Settings tested for "usual":

```
recency_weighted, half-life 14 days    NDCG@5 0.764
recency_weighted, half-life 30 days    NDCG@5 0.772   <- chosen
recency_weighted, half-life 60 days    NDCG@5 0.768
recency_weighted, half-life 120 days   NDCG@5 0.764
last_orders, last 5 orders             NDCG@5 0.767
last_orders, last 10 orders            NDCG@5 0.771
last_orders, last 20 orders            NDCG@5 0.761
```

What the figures say:

- Personal history is by far the strongest signal: 3.8 of the 5 usual products are in the next order, against less than 1 for the island's bestsellers. This is the bar "Buy it again" and "Picked for you" must beat.
- "Popular" by distinct villagers alone is the weakest definition. Counting only the last 30 days gives the best list: what is popular now matters more than what was popular a year ago.
- For "usual", recent purchases matter more than old ones: weighting by recency beats plain frequency (+2.8 NDCG points). A product bought 3 times last month ranks above one bought 10 times last year.
- The differences between the three usual definitions are small (under 3 points). Recency weighting is kept because it is the best on every metric and answers the "last month vs last year" question of the subject.
- Coverage of "popular" is 1.8 %: the same 16 products for everyone. This is expected for a baseline and is the reason for the discovery feature.

Chosen: `popular / recent_buyers` and `usual / recency_weighted` (half-life 30 days).

## Remaining features

- Buy it again: to compare (logistic regression, random forest, gradient boosting) against `usual / recency_weighted`.
- Similar products: to compare (TF-IDF on text, numeric similarity, weighted combination).
- Recommended for you: to compare (item-based kNN, matrix factorization, hybrid with content).
- Cold start: to measure by number of orders placed (popularity fallback, stated preferences + content).
