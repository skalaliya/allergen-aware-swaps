"""A small model for what the word list cannot see.

It reads pieces of words, three to five letters long, so "hazeluts" and "say lecithin" still look
like hazelnuts and soy lecithin. It also learns habits: potato chips with "natural flavours"
often declare milk.
"""

import re
from dataclasses import dataclass

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from .catalogue import Product
from .words import ALLERGENS

# Lupin is left to the word list. Six products declare it, too few to learn from or to score.
LEARNED = [key for key in ALLERGENS if key != "lupin"]
FEATURES = 20_000


@dataclass
class Model:
    vectorizer: TfidfVectorizer
    weights: np.ndarray
    """One row per word piece, one column per allergen."""
    bias: np.ndarray

    def probabilities(self, texts: list[str]) -> np.ndarray:
        scores = self.vectorizer.transform(texts) @ self.weights + self.bias
        return 1 / (1 + np.exp(-scores))


def train(texts: list[str], declared: np.ndarray) -> Model:
    vectorizer = TfidfVectorizer(
        analyzer="char_wb",
        ngram_range=(3, 5),
        min_df=3,
        max_features=FEATURES,
        sublinear_tf=True,
        dtype=np.float32,
    )
    features = vectorizer.fit_transform(texts)
    fits = [
        LogisticRegression(alpha=0.05, max_iter=500).fit(features, declared[:, column])
        for column in range(len(LEARNED))
    ]
    return Model(
        vectorizer,
        np.column_stack([fit.coef_[0] for fit in fits]).astype(np.float32),
        np.array([fit.intercept_[0] for fit in fits], dtype=np.float32),
    )


def labelled(products: list[Product]) -> list[Product]:
    """Products where the manufacturer's statement can serve as the answer.

    "Contain egg, tree nuts" without the s is usually a "may contain" whose first word was lost
    in the photo, so those products are left out.
    """
    return [
        p
        for p in products
        if p.readable
        and p.label.quote
        and all(re.match("contains", q, re.IGNORECASE) for q in p.label.quote.split(" / "))
        and p.label.before.count(",") >= 2
    ]


def answers(products: list[Product]) -> np.ndarray:
    return np.array([[key in p.label.contains for key in LEARNED] for p in products])
