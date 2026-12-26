# Allergen-aware swaps

Online grocery stores suggest a replacement when something is out of stock. For somebody with an
allergy, a similar product is not good enough. On real Australian labels, choosing the closest match
added an allergen that the shopper avoids in **55 of every 1,000 swaps**. With the checks in this
project it is **2.8**. It is not zero, and the app never calls a product safe.

**[Open the live app](https://allergen-aware-swaps.vercel.app)**

![The app: a pesto mayonnaise with its milk ingredients marked, and swaps where no milk was found](docs/swap.png)

It is a web app with no server. Somebody's allergies are health information, so the word list, the
model and the catalogue of 13,492 products all go to the browser. What the shopper avoids is never sent
anywhere.

## Does it work?

2,945 Australian products print a "Contains milk, soy" statement. That statement comes from the
manufacturer, who knows the recipe. I hid it, let each method work from the rest of the label, and
used it to mark the answers. No maker is in both the training and the test data. The one exception to
the hiding is the database's own allergen tags, which were probably made with the statement in view.

| Method | Harmful swaps per 1,000 | Allergens found | Missed (of 5,692) | False alarms |
|---|--:|--:|--:|--:|
| No check | 54.7 | | | |
| Allergen tags in the database | 4.0 | 93.7% | 357 | 865 |
| Word list | 3.5 | 96.2% | 215 | 160 |
| Model alone | 10.5 | 92.1% | 451 | 443 |
| **Word list and model** | **2.8** | **97.5%** | **142** | **529** |

What I take from this:

- **The plain word list does most of the work.** Alone, the model is worse than the list.
- **The model adds a safety net, at a price.** It catches 73 allergens that the list misses and raises
  369 more false alarms. For allergies I think that is a good trade: a false alarm hides one product,
  and a miss can hurt somebody.
- **It is mostly habit, not spelling.** About 15 of the 73 are misspellings such as "hazeluts" and "say
  bean oil". The rest are patterns, such as flavoured corn chips that declare soy or milk without naming it.
- **The average hides the hard cases.** A shopper who avoids soy gets a harmful swap 216 times in 1,000
  with no check and 18 with both. For milk it is 186 and 7.
- The gap between 3.5 and 2.8 is 65 harmful swaps against 52. That is a small number of cases, so I
  would not promise that exact size elsewhere.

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
4. **Check every candidate.** Each allergen is declared, suspected, a possible trace, or not found. The
   product's name counts too. A product without a readable ingredient list in English is never offered.

The model is small on purpose. It is 20,000 weights per allergen, it runs in the browser on each key
press, and its score can be traced to pieces of the label. The browser has its own copy of the
label reader in TypeScript, and [a test](web/src/parity.test.ts) compares it with the Python one on
400 real labels.

![Reading a label: hazelnut is misspelled, and only the model notices](docs/label.png)

## Privacy

- What you avoid, search for or paste stays on the page. It is not sent, and it is not saved: closing the
  tab forgets it.
- There are no cookies, accounts, analytics or outside scripts. The live site's
  [Content Security Policy](vercel.json) lets the page load files only from its own address, so the
  browser itself enforces this.
- One thing does show. Opening a product loads one of 64 data files, each with about 210 products. The host
  (Vercel) sees that request and the visitor's IP address, as any web host would. It cannot see the
  product or the allergy.

## What a review caught

An early version offered a peanut butter to people who avoid peanuts. Its label was in French, the word
list knows only English, and "nothing found" looked like good news. None of the scores above noticed,
because the test products all have an English statement. Labels that are not in English are now treated
as unreadable, and [the products involved are regression tests](tests/test_gate.py).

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
- The word list was extended while reading labels from this same data, so its score may flatter it on
  labels it has never met.
- Lupin has too few examples to train on or to score, so only the word list covers it.

## Data and licence

Product data © [Open Food Facts](https://openfoodfacts.org) contributors, from the export of
25 December 2026, under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/1-0/).
That covers `data/` and `web/public/data/`. The code is under the [MIT licence](LICENSE).
