import json

import numpy as np
import pytest

from swaps import catalogue, evaluate, statement
from swaps.model import labelled


@pytest.fixture(scope="module")
def products():
    return catalogue.load()


def test_no_brand_or_recipe_sits_on_both_sides_of_a_split(products):
    test = labelled(products)
    groups = evaluate.brands(test)
    for key in (
        lambda p: evaluate.brand_key(p.brand) or p.code,
        lambda p: p.label.before.lower()[:120],
    ):
        seen = {}
        for product, group in zip(test, groups):
            assert seen.setdefault(key(product), group) == group


def test_the_answer_is_not_in_the_question(products):
    for product in labelled(products):
        question = product.label.before
        assert product.text.startswith(question)
        assert not statement.read(question).quote


def test_the_threshold_respects_the_budget():
    rng = np.random.default_rng(1)
    truth = rng.random((2000, 3)) < 0.2
    guess = np.clip(truth * 0.5 + rng.random(truth.shape) * 0.6, 0, 1)
    listed = np.zeros(truth.shape, dtype=bool)
    threshold = evaluate.pick_threshold(guess, listed, truth)
    assert ((guess >= threshold) & ~truth).sum() / (~truth).sum() <= evaluate.FALSE_ALARM_BUDGET
    lower = threshold - 0.05
    assert ((guess >= lower) & ~truth).sum() / (~truth).sum() > evaluate.FALSE_ALARM_BUDGET


def test_the_published_word_list_score_is_still_true(products):
    """Changing the word list without running the evaluation again fails here."""
    test = labelled(products)
    truth = evaluate.answers(test)
    listed = evaluate.by_words([p.label.before for p in test])
    published = json.loads(evaluate.RESULTS.read_text())["detection"]["word list"]
    assert int((truth & ~listed).sum()) == published["missed"]
    assert int((listed & ~truth).sum()) == published["false_alarms"]


def test_one_maker_with_many_spellings_is_one_group():
    names = ["Arnott's", "Arnott\u2019s", "ARNOTTS", "Arnott`s"]
    assert len({evaluate.brand_key(name) for name in names}) == 1
    assert evaluate.brand_key("Red Rock Deli") == evaluate.brand_key("Smith\u2019s")
