"""Find products that could stand in for one another."""

import numpy as np
from scipy.sparse import csr_matrix, hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

from .catalogue import Product

# The name says what a product is. Its first ingredients say what it is made of, which keeps
# "chicken noodle soup" away from "chicken stock". Later ingredients are mostly additives.
NAME, INGREDIENTS, CATEGORY = 1.0, 0.5, 0.7
FIRST_INGREDIENTS = 5
CLOSE_ENOUGH = 0.30


def _start(product: Product) -> str:
    return " ".join(product.label.before.split(",")[:FIRST_INGREDIENTS])


def vectors(products: list[Product], use_category: bool = True) -> csr_matrix:
    names = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, stop_words="english")
    starts = TfidfVectorizer(sublinear_tf=True, stop_words="english")
    parts = [
        names.fit_transform([p.name for p in products]) * NAME,
        starts.fit_transform([_start(p) for p in products]) * INGREDIENTS,
    ]
    if use_category:
        tags = TfidfVectorizer(analyzer=lambda p: p.categories)
        parts.append(tags.fit_transform(products) * CATEGORY)
    return normalize(hstack(parts, format="csr", dtype=np.float32))


def nearest(matrix: csr_matrix, rows: np.ndarray, count: int) -> tuple[np.ndarray, np.ndarray]:
    """The closest other products for each row, best first, and how close they are."""
    found, scores = [], []
    for start in range(0, len(rows), 500):
        chunk = rows[start : start + 500]
        block = (matrix[chunk] @ matrix.T).toarray()
        block[np.arange(len(chunk)), chunk] = -1
        top = np.argpartition(-block, count, axis=1)[:, :count]
        top_scores = np.take_along_axis(block, top, axis=1)
        order = np.argsort(-top_scores, axis=1, kind="stable")
        found.append(np.take_along_axis(top, order, axis=1))
        scores.append(np.take_along_axis(top_scores, order, axis=1))
    return np.vstack(found), np.vstack(scores)
