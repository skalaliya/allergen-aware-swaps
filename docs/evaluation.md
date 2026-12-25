# How the numbers were measured

`python -m swaps.evaluate` writes everything here to [reports/results.json](../reports/results.json).

## The answer key

Australian manufacturers must declare certain allergens, and many print a line such as "Contains
milk, soy". 2,945 distinct products have such a line and at least three ingredients in English.

The line is removed, along with everything after it, before any method sees the label. What is left is
the ingredient list. The word list and the model have to work from that.

The database tags are the exception. They were probably derived from the full label, statement
included, so they had an advantage. They still missed 6.3% of what the statements declare.

## Keeping training and test apart

Products of one maker repeat the same phrases, so a random split would let the model recognise a maker
and look better than it is. The five folds are split by maker: 1,158 groups, none on both sides.

"Arnott's", "Arnott’s" and "Arnotts" are one maker, "Coles Finest" goes with "Coles", and the chip
brands that share recipes with Smith's are one group. The first split used the brand as typed and missed
all of that. Fixing it moved the harmful swaps from 2.3 to 2.8 in 1,000.

The threshold is chosen inside the training brands only: the lowest one that keeps the false alarms
of the list and the model together under 3%. It came out at 0.30 in every fold, and the app uses
the same.

The ranges come from resampling whole makers 2,000 times.

| Method | Allergens found | 95% range | False alarms |
|---|--:|--:|--:|
| Database tags | 93.7% | 92.1% to 95.2% | 3.6% |
| Word list | 96.2% | 94.5% to 97.4% | 0.7% |
| Model alone | 92.1% | 90.9% to 93.3% | 1.9% |
| Word list and model | 97.5% | 96.6% to 98.3% | 2.2% |

## Harmful swaps

For each product and each allergen that its label does not declare, imagine a shopper who avoids that
allergen. The method offers the most similar product that it believes is fine. The swap is harmful if
the statement on that product declares the allergen.

A method that rejects everything would never be harmful, so the share of requests that got an offer
matters too. It is between 77% and 79% for every method.

The candidates here are the 2,945 products with a statement. The app chooses from 13,492.

| Avoided allergen | No check | Word list | Word list and model |
|---|--:|--:|--:|
| Soy | 215.9 | 22.2 | 17.9 |
| Milk | 186.1 | 9.1 | 7.0 |
| Wheat and gluten | 163.3 | 8.5 | 7.7 |
| Egg | 45.3 | 1.0 | 1.0 |
| Tree nuts | 36.0 | 3.4 | 2.4 |
| Sesame | 32.7 | 0.0 | 0.0 |
| Sulphites | 26.0 | 1.4 | 0.9 |
| Peanut | 20.9 | 1.8 | 1.4 |
| Fish | 7.1 | 1.8 | 1.8 |
| Crustaceans and molluscs | 4.3 | 0.4 | 0.4 |

The headline figure averages all ten. Rare allergens pull it down, because most products contain none.

In the app the statement is not hidden, and the database tags count as well. So these figures describe
a label whose statement is missing, which is most of them.

## Is a "similar" product really similar?

With the category hidden from the search, 85% of the suggestions still share a category with the
original, against 17% for random pairs. 29% are in exactly the same narrow category.

## Weak spots

- **The answer key has errors.** Some statements were cut off or misread in the photo. A few "misses"
  are the statement being wrong.
- **The word list saw the test data.** It was extended while reading labels from this data. The model is
  held out by maker, and the list is not.
- **Sulphites** must be declared only from 10 mg/kg, so an additive code on the label does not settle
  whether the statement will name them.
- **The model learns habits as well as ingredients.** Flavoured chips often declare milk, so it
  suspects milk in flavoured chips. That can be useful, but it is a guess about the recipe and the app
  shows it as "suspected".
- **The model's scores are not exact probabilities.** The calibration table in the results file shows
  it slightly too cautious in the middle of the range.
- **The app's model is trained on all 2,945 products**, so the scores that it shows for those same
  products flatter it. The table above does not have that problem.
