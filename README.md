# Allergen-aware swaps

Online grocery stores suggest a replacement when something is out of stock. For somebody with an
allergy, a similar product is not good enough. On real Australian labels, choosing the closest match
added an allergen that the shopper avoids in **54 of every 1,000 swaps**. With the checks in this
project it is **2.3**. It is not zero, and the app never calls a product safe.

![The app: a pesto mayonnaise with its milk ingredients marked, and swaps where no milk was found](docs/swap.png)

It is a web app with no server. Somebody's allergies are health information, so the word list, the
model and the catalogue of 14,671 products all go to the browser, and nothing about the shopper is
sent anywhere.

## Does it work?

3,001 Australian products print a "Contains milk, soy" statement. That statement comes from the
manufacturer, who knows the recipe. I hid it, let each method work from the rest of the label, and
used it to mark the answers. No brand is in both the training and the test data.

| Method | Harmful swaps per 1,000 | Allergens found | Missed (of 5,775) | False alarms |
|---|--:|--:|--:|--:|
| No check | 53.9 | | | |
| Allergen tags in the database | 4.0 | 93.4% | 384 | 873 |
| Word list | 3.5 | 96.1% | 228 | 164 |
| Model alone | 9.4 | 92.6% | 427 | 451 |
| **Word list and model** | **2.3** | **97.7%** | **135** | **544** |

What I take from this:

- **The plain word list does most of the work.** Alone, the model is worse than the list.
- **The model earns its place on spelling.** Labels in this data were often read from photos, so they
  say "hazeluts" and "say lecithin". The model catches 93 allergens that the list misses.
- **That costs 380 more false alarms.** For allergies I think it is a good trade. A false alarm hides
  one product, and a miss can hurt somebody.
- The gap between 3.5 and 2.3 is 66 harmful swaps against 43, so treat its exact size with care.

[docs/evaluation.md](docs/evaluation.md) has the method, the ranges and the weak spots.

## How it works

```mermaid
flowchart LR
    O[Open Food Facts<br>labels] --> R["Read the label:<br>contains, may contain, ingredients"]
    R --> W[Word list]
    R --> M[Model on<br>word pieces]
    W --> G{Gate}
    M --> G
    O --> S[Similar products] --> G
    G --> A[Swaps, and why the<br>others were left out]
```

1. **Read the label.** "Contains milk. May contain nuts. Gluten free." holds three kinds of claim. The
   parser separates them, so that "gluten free" does not count as gluten.
2. **Look for allergens** with a list of names, words and additive codes for 11 allergen groups, and
   with a logistic regression on pieces of words, three to five letters long.
3. **Rank similar products** by name, first ingredients and category.
4. **Check every candidate.** Each allergen is declared, suspected, a possible trace, or not found. A
   product with no readable ingredient list is never offered. Missing data is never good news.

The model is small on purpose. It is 20,000 weights per allergen, it runs in the browser on each key
press, and its score can be traced to pieces of the label. The browser has its own copy of the
label reader in TypeScript, and [a test](web/src/parity.test.ts) compares it with the Python one on
400 real labels.

![Reading a label: hazelnut is misspelled, and only the model notices](docs/label.png)

## Run it

You need Node 22 or later. The data is already in the repo.

```sh
cd web
npm ci
npm run dev
```

To rebuild everything from the snapshot, with [uv](https://docs.astral.sh/uv/):

```sh
uv sync
uv run pytest
uv run python -m swaps.evaluate   # about 4 minutes, writes reports/results.json
uv run python -m swaps.export     # writes the files that the app loads
```

## Limits

- **This is not a medical tool.** Recipes change, and volunteers typed or photographed these labels at
  different times. Always read the packet.
- Of 87,643 Australian products in the database, only 18,113 have ingredient text. The rest cannot be
  judged.
- The test covers products that print a statement. Products without one may be harder.
- "Similar" was checked against product categories, not with shoppers. There are no prices and no
  stock levels, because the data has none.
- Lupin has too few examples to train on or to score, so only the word list covers it.

## Data and licence

Product data © [Open Food Facts](https://openfoodfacts.org) contributors, from the export of
25 December 2026, under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/1-0/).
That covers `data/` and `web/public/data/`. The code is under the [MIT licence](LICENSE).
