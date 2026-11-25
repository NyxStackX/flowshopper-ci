# Model comparison

## Evaluation protocol

The same protocol for every feature (see DECISIONS.md, "Common evaluation protocol"):

- training data: every order placed before 1 September 2026, so nothing from the future is used;
- held-out data: the first order of each villager after that date;
- 882 villagers with a history before the cutoff are evaluated; 52 villagers who only started after it are kept for cold start;
- k = 5, because villagers get short lists;
- metrics: Precision@5, Recall@5, NDCG@5, hit rate (at least one right product in the list) and the average number of products suggested;
- the allergen filter is applied before ranking, as in production: an unknown allergen field is never safe for a villager who declared an allergen.

Reproduce, from `reco/`:

```bash
python scripts/evaluate_feature1.py      # about 1 s
python scripts/evaluate_feature2.py      # under a minute, the random forest is the slowest
```

## Trending and usual products

```
Approach               P@5     R@5     NDCG@5   Hit@5
popular_buyers         0.154   0.040   0.163    0.536
popular_purchases      0.172   0.045   0.181    0.587
popular_buyers_30d     0.172   0.044   0.179    0.578   <- served
usual                  0.789   0.216   0.809    0.990
usual_last10           0.815   0.224   0.826    0.991
usual_decay5           0.818   0.225   0.829    0.992   <- served, baseline of the next features
```

What the figures say:

- Personal history is by far the strongest signal: about 4 of the 5 usual products are in the next order, against less than 1 for the island's bestsellers. This is the bar the next features must beat.
- Counting villagers or purchases gives almost the same "popular" list; counting only the last 30 days keeps what is popular now and gives the same quality (0.179 against 0.181, within noise). It is the list served, with the reason "Bought by 220 villagers this month".
- For "usual", recent orders matter more than old ones: a weight halved every 5 orders beats plain frequency by 2 NDCG points.

## Buy it again

A binary classifier: for a villager and a product they already bought, will it be in their next order? Features only come from the orders placed before the predicted one (frequency, recency, regularity, overdue ratio, size of recent baskets, price and category of the product). About 395,000 training examples, 28 % positive: imbalanced, so ranking metrics and average precision are used rather than accuracy.

```
Approach                       P@5     R@5     NDCG@5   Avg. precision   ROC-AUC   Fit
Baseline: usual_decay5         0.818   0.225   0.829    -                -         -
buy_again_logreg               0.812   0.222   0.821    0.773            0.899     3.4 s
buy_again_rf                   0.831   0.232   0.839    0.798            0.912     46.7 s
buy_again_hgb                  0.829   0.232   0.836    0.800            0.912     9.6 s   <- served
```

- Logistic regression does not beat the baseline: a linear model cannot combine "bought often" with "not bought for a while".
- Both tree models beat the baseline. Gradient boosting is kept: same quality as the random forest (0.836 against 0.839 NDCG@5, same ROC-AUC) for a training 5 times faster.

Confidence threshold (random forest, same behavior expected for gradient boosting):

```
min_proba   Precision of what is shown   Avg. suggested   Villagers with no suggestion
0.0         0.836                        4.97             0.0 %
0.5         0.847                        4.86             0.1 %
0.7         0.858                        4.47             2.3 %   <- served
0.8         0.880                        3.00             17.7 %
```

At 0.7 the store stays quiet for 2.3 % of the villagers instead of suggesting the wrong products, and still shows 4 to 5 products to almost everyone.

## Remaining features

- Similar products: to compare (TF-IDF on text, numeric similarity, weighted combination).
- Recommended for you: to compare (item-based kNN, matrix factorization, hybrid with content).
- Cold start: to measure on the 52 new villagers, by number of orders placed.
