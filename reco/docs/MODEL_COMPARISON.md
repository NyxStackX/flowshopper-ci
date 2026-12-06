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
python scripts/evaluate_similar.py       # similar products, about 30 s
python scripts/evaluate_feature4.py      # picked for you, about 1 minute
python scripts/evaluate_feature5.py      # cold start, about 1 minute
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

## Similar products

Similar products are judged on 300 reference products (top 5), since there is no "right answer" in the orders: the suggestions should be the same kind of product, share labels, have a close Nutri-Score and price, never be another size of the same product and never break the allergen filter.

```
Approach                  Same kind   Labels   Nutri gap   Price +/-50%   Coverage   ms/query
category_only (baseline)  1.00        0.58     1.20        0.41           0.11       19.5
text_only (TF-IDF)        0.83        0.70     0.64        0.75           0.77       23.3
combined                  1.00        0.86     0.25        0.88           0.79       24.8   <- served
```

What the figures say:

- The combined score (subcategory, TF-IDF on names and descriptions, labels, unit price, Nutri-Score) keeps the same kind of product like the baseline, but with closer labels, Nutri-Score and price, and covers 79 % of the catalog instead of 11 %.
- No approach suggests another size of the reference product or a product the villager cannot eat.
- The reason lists what is shared and what changes, for example "Same kind of product (Bakery), both vegan, cheaper (-52% per piece), same Nutri-Score C".

## Picked for you

"Picked for you" only suggests products the villager has never bought, so it is judged on discovery: the 706 villagers whose next order holds at least one new product.

```
Approach                       P@5     R@5     NDCG@5   Hit@5   Coverage   Top-20 share
popular_unseen (baseline)      0.012   0.022   0.019    0.059   0.03       0.97
item_knn                       0.034   0.063   0.053    0.152   0.22       0.36   <- served
content_profile                0.013   0.023   0.021    0.062   0.33       0.09
hybrid_weighted_a0.7           0.031   0.060   0.051    0.142   0.22       0.38
hybrid_weighted_a0.7_diverse   0.016   0.036   0.025    0.082   0.37       0.00
hybrid_rerank                  0.021   0.047   0.038    0.103   0.24       0.37
```

What the figures say:

- Item-based nearest neighbours on the orders find a new product of the next order 2.6 times as often as the island's bestsellers (hit rate 0.152 against 0.059), and only a third of their suggestions are bestsellers.
- Content similarity alone discovers little; mixing it in does not beat the nearest neighbours.
- Discovery is a hard task: the figures cannot be compared with "usual" (P@5 0.818), which re-suggests what villagers already buy.

## Cold start

Cold start is measured on 697 villagers, by hiding all but their first n orders. 596 of the 1,000 villagers declared favourite aisles.

```
Known orders   Island popular   Cold start, no prefs   Cold start   Switch at 3 orders
0              0.172            0.172                  0.185        0.185
1              0.172            0.673                  0.617        0.185
2              0.172            0.769                  0.741        0.185
3              0.172            0.794                  0.783        0.796
5              0.172            0.812                  0.809        0.808
13             0.172            0.818                  0.816        0.820
```

Figures are P@5. What they say:

- With no order at all, the declared favourite aisles raise precision from 0.172 to 0.185 (NDCG@5 0.205, hit rate 0.628).
- From the first order, blending the villager's own history matters much more: P@5 0.617 after one order, where switching only at 3 orders stays at 0.185.
- After one or two orders, the declared aisles cost a few points (0.617 against 0.673 without them): their weight should fade faster once the villager has a history. Kept as is for the hand-in, noted as the next tuning.
- The blend joins "usual" smoothly as orders come, so the store never has a gap between the two.

## Remaining features

- Search reordering: not done.
