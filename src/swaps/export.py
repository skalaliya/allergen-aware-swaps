"""Write the files that the web app loads.

The app has no server. Somebody's allergies are health information, and the simplest way to
protect them is never to send them anywhere. So the word list, the model and the catalogue go to
the browser, and every decision is made there.
"""

import base64
import json
import shutil
from pathlib import Path

import numpy as np

from . import catalogue, similar, words
from .evaluate import RESULTS
from .gate import Finding, judge
from .model import LEARNED, Model, answers, labelled, train
from .words import ALLERGENS

OUT = Path("web/public/data")
FIXTURE = Path("web/src/fixtures/parity.json")
SHARDS = 64
NEIGHBOURS = 120


def threshold() -> float:
    """The middle of the thresholds that the evaluation chose, one per fold."""
    return float(np.median(json.loads(RESULTS.read_text())["thresholds"]))


def _model_file(model: Model) -> dict:
    # Two bytes per weight instead of eight digits takes the model from 2 MB to half of that.
    # web/src/parity.test.ts checks that the scores hardly move.
    scale = np.abs(model.weights).max(axis=0) / 32767
    small = np.round(model.weights / scale).astype("<i2")
    pieces = sorted(model.vectorizer.vocabulary_, key=model.vectorizer.vocabulary_.get)
    return {
        "allergens": LEARNED,
        "threshold": threshold(),
        "scale": [float(s) for s in scale],
        "bias": [round(float(b), 5) for b in model.bias],
        "pieces": pieces,
        "idf": [round(float(x), 4) for x in model.vectorizer.idf_],
        "weights": base64.b64encode(small.tobytes()).decode(),
    }


def _write(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")))


def _bits(findings: dict[str, Finding], wanted: Finding) -> int:
    return sum(1 << i for i, key in enumerate(ALLERGENS) if findings[key] == wanted)


def run() -> None:
    products = [p for p in catalogue.load() if p.readable and p.name]
    training = labelled(products)
    model = train([p.label.before for p in training], answers(training))
    probability = model.probabilities([p.ingredients for p in products])
    limit = threshold()

    matrix = similar.vectors(products)
    found, scores = similar.nearest(matrix, np.arange(len(products)), NEIGHBOURS)

    index, shards = [], [{} for _ in range(SHARDS)]
    for i, product in enumerate(products):
        findings = judge(product, {k for k, p in zip(LEARNED, probability[i]) if p >= limit})
        index.append(
            [
                product.name,
                product.brand,
                _bits(findings, Finding.DECLARED),
                _bits(findings, Finding.SUSPECTED),
                _bits(findings, Finding.TRACES),
            ]
        )
        close = scores[i] >= similar.CLOSE_ENOUGH
        shards[i % SHARDS][i] = {
            "code": product.code,
            "text": product.text,
            "tags": sorted(product.tags),
            "similar": found[i][close].tolist(),
        }

    shutil.rmtree(OUT, ignore_errors=True)
    _write(OUT / "model.json", _model_file(model))
    _write(
        OUT / "words.json",
        {
            key: {
                "label": a.label,
                "names": a.names,
                "words": a.words,
                "codes": a.codes,
                "not": a.exceptions,
            }
            for key, a in ALLERGENS.items()
        },
    )
    _write(OUT / "english.json", sorted(catalogue.ENGLISH))
    _write(OUT / "index.json", index)
    for number, shard in enumerate(shards):
        _write(OUT / f"products/{number}.json", shard)
    shutil.copy(RESULTS, OUT / "results.json")

    # The browser reads labels with its own copy of this logic. These real labels, with the
    # answers that Python gives, are how the two copies are kept the same.
    rng = np.random.default_rng(0)
    _write(
        FIXTURE,
        [
            {
                "text": products[i].text,
                "contains": sorted(products[i].label.contains),
                "mayContain": sorted(products[i].label.may_contain),
                "before": products[i].label.before,
                "ingredients": products[i].ingredients,
                "words": [[h.allergen, h.word] for h in words.find(products[i].label.rest)],
                "scores": [round(float(p), 4) for p in probability[i]],
            }
            for i in rng.choice(len(products), 400, replace=False)
        ],
    )
    print(f"{len(products)} products, threshold {limit}")


if __name__ == "__main__":
    run()
