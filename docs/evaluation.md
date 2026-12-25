# How the numbers were measured

`python -m swaps.evaluate` writes everything here to [reports/results.json](../reports/results.json).

## The answer key

Australian manufacturers must declare certain allergens, and many print a line such as "Contains
milk, soy". 3,001 distinct products have such a line and at least three ingredients.

The line is removed, along with everything after it, before any method sees the label. What is left is
the ingredient list. The word list and the model have to work from that.

The database tags are the exception. They were probably derived from the full label, statement
included, so they had an advantage. They still missed 6.6% of what the statements declare.

## Keeping training and test apart

Products of one brand repeat the same phrases, so a random split would let the model recognise a brand
and look better than it is. The five folds are split by brand: 1,324 groups, none on both sides.

The threshold is chosen inside the training brands only: the lowest one that keeps the false alarms
of the list and the model together under 3%. It came out at 0.30 in four folds and 0.25 in one. The app uses 0.30.

The ranges come from resampling whole brands 2,000 times.

| Method | Allergens found | 95% range | False alarms |
|---|--:|--:|--:|
| Database tags | 93.4% | 91.8% to 94.7% | 3.6% |
| Word list | 96.1% | 95.1% to 96.9% | 0.7% |
| Model alone | 92.6% | 91.6% to 93.6% | 1.9% |
| Word list and model | 97.7% | 97.1% to 98.2% | 2.2% |

## Harmful swaps

For each product and each allergen that its label does not declare, imagine a shopper who avoids that
allergen. The method offers the most similar product that it believes is fine. The swap is harmful if
the statement on that product declares the allergen.

A method that rejects everything would never be harmful, so the share of requests that got an offer
matters too. It is between 77% and 79% for every method.

In the app the statement is not hidden, and the database tags count as well. So these figures describe
a label whose statement is missing, which is most of them.

## Is a "similar" product really similar?

With the category hidden from the search, 85% of the suggestions still share a category with the
original, against 18% for random pairs. 29% are in exactly the same narrow category.

## Weak spots

- **The answer key has errors.** Some statements were cut off or misread in the photo. A few "misses"
  are the statement being wrong.
- **Sulphites** must be declared only from 10 mg/kg, so an additive code on the label does not settle
  whether the statement will name them.
- **The model learns habits as well as ingredients.** Flavoured chips often declare milk, so it
  suspects milk in flavoured chips. That can be useful, but it is a guess about the recipe and the app
  shows it as "suspected".
- **The model's scores are not exact probabilities.** The calibration table in the results file shows
  it slightly too cautious in the middle of the range.
- **The app's model is trained on all 3,001 products**, so the scores that it shows for those same
  products flatter it. The table above does not have that problem.
