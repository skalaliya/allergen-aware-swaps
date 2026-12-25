"""Mark each method against what manufacturers declare.

Every score here comes from products whose brand the model did not see in training. The label's
own "Contains ..." statement is the answer key and is cut out of the text that a method reads.
"""

import itertools
import json
import re
import unicodedata
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from sklearn.model_selection import GroupKFold

from . import catalogue, similar, words
from .catalogue import Product
from .model import LEARNED, answers, labelled, train

FOLDS = 5
FALSE_ALARM_BUDGET = 0.03
THRESHOLDS = np.round(np.arange(0.05, 0.96, 0.05), 2)
RESULTS = Path("reports/results.json")


# One maker, many names on the packet. These share recipes and the wording of the statement.
SNACK_BRANDS = {
    "smiths", "twisties", "doritos", "red rock deli", "sunbites", "tostitos", "cheetos",
    "burger rings", "grain waves", "lays", "nobbys", "parkers",
}  # fmt: skip


def brand_key(brand: str) -> str:
    """The same key for "Arnott's", "Arnott\u2019s" and "Arnotts"."""
    plain = unicodedata.normalize("NFKD", brand).encode("ascii", "ignore").decode().lower()
    plain = " ".join(re.sub(r"[^a-z0-9 ]", "", plain.replace("-", " ")).split())
    return "smiths" if plain in SNACK_BRANDS else plain


def brands(products: list[Product]) -> np.ndarray:
    """One group per maker. Products that share a recipe word for word share a group too."""
    parent: dict[str, str] = {}

    def root(key: str) -> str:
        while parent.setdefault(key, key) != key:
            key = parent[key]
        return key

    keys = [brand_key(p.brand) or p.code for p in products]
    for product, key in zip(products, keys):
        parent[root("text:" + product.label.before.lower()[:120])] = root("brand:" + key)
        # "Coles Finest" goes with "Coles".
        words_in = key.split()
        for size in range(1, len(words_in)):
            shorter = " ".join(words_in[:size])
            if len(shorter) >= 4 and shorter in keys:
                parent[root("brand:" + key)] = root("brand:" + shorter)
    return np.unique([root("brand:" + key) for key in keys], return_inverse=True)[1]


def by_words(texts: list[str]) -> np.ndarray:
    found = [{hit.allergen for hit in words.find(text)} for text in texts]
    return np.array([[key in f for key in LEARNED] for f in found])


def by_tags(products: list[Product]) -> np.ndarray:
    return np.array([[key in p.tags for key in LEARNED] for p in products])


def pick_threshold(probability: np.ndarray, listed: np.ndarray, truth: np.ndarray) -> float:
    """The lowest threshold that keeps false alarms, together with the word list, in budget."""
    for threshold in THRESHOLDS:
        flagged = listed | (probability >= threshold)
        if (flagged & ~truth).sum() / (~truth).sum() <= FALSE_ALARM_BUDGET:
            return float(threshold)
    return 1.0


def held_out(texts: list[str], truth: np.ndarray, groups: np.ndarray, folds: int) -> np.ndarray:
    probability = np.zeros(truth.shape)
    for fit, test in GroupKFold(folds).split(texts, groups=groups):
        model = train([texts[i] for i in fit], truth[fit])
        probability[test] = model.probabilities([texts[i] for i in test])
    return probability


def _outer_fold(job: tuple) -> tuple[np.ndarray, np.ndarray, float]:
    texts, truth, groups, listed, fit, test = job
    inner = [texts[i] for i in fit]
    # The threshold is chosen inside the training brands, so the test brands play no part in it.
    guess = held_out(inner, truth[fit], groups[fit], 3)
    threshold = pick_threshold(guess, listed[fit], truth[fit])
    probability = train(inner, truth[fit]).probabilities([texts[i] for i in test])
    return test, probability, threshold


def score(flagged: np.ndarray, truth: np.ndarray, groups: np.ndarray) -> dict:
    caught = flagged & truth
    alarms = flagged & ~truth
    # Resample whole brands: products of one brand repeat the same wording.
    rng = np.random.default_rng(0)
    n = groups.max() + 1
    caught_by = np.bincount(groups, caught.sum(1), n)
    truth_by = np.bincount(groups, truth.sum(1), n)
    draws = rng.integers(0, n, (2000, n))
    recall = caught_by[draws].sum(1) / truth_by[draws].sum(1)
    return {
        "declared": int(truth.sum()),
        "missed": int((truth & ~flagged).sum()),
        "recall": round(float(caught.sum() / truth.sum()), 4),
        "recall_95": [round(float(x), 4) for x in np.quantile(recall, [0.025, 0.975])],
        "false_alarms": int(alarms.sum()),
        "false_alarm_rate": round(float(alarms.sum() / (~truth).sum()), 4),
        "products_with_a_miss": round(float((truth & ~flagged).any(1).mean()), 4),
    }


def calibration(probability: np.ndarray, truth: np.ndarray) -> list[dict]:
    edges = [0, 0.05, 0.2, 0.5, 0.8, 0.95, 1.0001]
    rows = []
    for low, high in itertools.pairwise(edges):
        inside = (probability >= low) & (probability < high)
        rows.append(
            {
                "from": low,
                "to": min(high, 1),
                "count": int(inside.sum()),
                "predicted": round(float(probability[inside].mean()), 3),
                "observed": round(float(truth[inside].mean()), 3),
            }
        )
    return rows


def swaps(products: list[Product], truth: np.ndarray, methods: dict[str, np.ndarray]) -> dict:
    """Swap every product for a shopper who avoids one allergen that it does not contain.

    Each method takes the most similar product that it believes is fine. The manufacturer's
    statement then says whether the swap put the allergen in the basket.
    """
    matrix = similar.vectors(products)
    found, scores = similar.nearest(matrix, np.arange(len(products)), 40)
    result = {}
    for name, flagged in methods.items():
        asked, offered, harmful = np.zeros((3, truth.shape[1]), dtype=int)
        for i in range(len(products)):
            options = found[i][scores[i] >= similar.CLOSE_ENOUGH]
            for a in np.flatnonzero(~truth[i]):
                asked[a] += 1
                allowed = options[~flagged[options, a]]
                if len(allowed):
                    offered[a] += 1
                    harmful[a] += truth[allowed[0], a]
        result[name] = {
            "asked": int(asked.sum()),
            "offered": int(offered.sum()),
            "offered_share": round(offered.sum() / asked.sum(), 4),
            "harmful": int(harmful.sum()),
            "harmful_per_1000": round(1000 * harmful.sum() / offered.sum(), 2),
            "harmful_per_1000_by_allergen": {
                key: round(1000 * harmful[a] / offered[a], 1) for a, key in enumerate(LEARNED)
            },
        }
    return result


def relevance(products: list[Product]) -> dict:
    """Do neighbours belong on the same shelf? The category is hidden from the search for this."""
    known = [p for p in products if len(p.categories) >= 3]
    matrix = similar.vectors(known, use_category=False)
    found, scores = similar.nearest(matrix, np.arange(len(known)), 5)
    shelf = np.array([p.categories[-1] for p in known])
    parent = [set(p.categories[1:]) for p in known]
    close = scores >= similar.CLOSE_ENOUGH
    rng = np.random.default_rng(0)
    chance = [bool(parent[i] & parent[j]) for i, j in rng.integers(0, len(known), (20_000, 2))]
    related = np.array([[bool(parent[i] & parent[j]) for j in row] for i, row in enumerate(found)])
    return {
        "products": len(known),
        "same_exact_category": round(float((shelf[found] == shelf[:, None])[close].mean()), 3),
        "related_category": round(float(related[close].mean()), 3),
        "related_by_chance": round(float(np.mean(chance)), 3),
    }


def coverage(products: list[Product], counts: dict[str, int]) -> dict:
    quoted = [p for p in products if p.label.quote]
    pairs = [(p, a) for p in quoted for a in p.label.contains if a in LEARNED]
    return {
        **counts,
        "distinct": len(products),
        "readable": sum(p.readable for p in products),
        "with_statement": len(quoted),
        "statement_pairs": len(pairs),
        "statement_pairs_missing_from_tags": sum(a not in p.tags for p, a in pairs),
    }


def run() -> dict:
    products = catalogue.load()
    test = labelled(products)
    texts = [p.label.before for p in test]
    truth, groups, listed = answers(test), brands(test), by_words(texts)

    jobs = [
        (texts, truth, groups, listed, fit, held)
        for fit, held in GroupKFold(FOLDS).split(texts, groups=groups)
    ]
    probability = np.zeros(truth.shape)
    learned = np.zeros(truth.shape, dtype=bool)
    thresholds = []
    with ProcessPoolExecutor(4) as pool:
        for held, guess, threshold in pool.map(_outer_fold, jobs):
            probability[held] = guess
            learned[held] = guess >= threshold
            thresholds.append(threshold)

    methods = {
        "database tags": by_tags(test),
        "word list": listed,
        "model": learned,
        "word list and model": listed | learned,
    }
    no_check = {"no check": np.zeros(truth.shape, dtype=bool)}
    results = {
        "coverage": coverage(products, json.loads(Path("data/snapshot.json").read_text())),
        "test": {"products": len(test), "brand_groups": int(groups.max() + 1)},
        "thresholds": thresholds,
        "detection": {name: score(m, truth, groups) for name, m in methods.items()},
        "by_allergen": {
            key: {
                "declared": int(truth[:, j].sum()),
                **{
                    name: {
                        "missed": int((truth & ~m)[:, j].sum()),
                        "false_alarms": int((m & ~truth)[:, j].sum()),
                    }
                    for name, m in methods.items()
                },
            }
            for j, key in enumerate(LEARNED)
        },
        "calibration": calibration(probability, truth),
        "swaps": swaps(test, truth, no_check | methods),
        "relevance": relevance([p for p in products if p.readable and p.name]),
    }
    RESULTS.parent.mkdir(exist_ok=True)
    RESULTS.write_text(json.dumps(results, indent=2) + "\n")
    return results


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
