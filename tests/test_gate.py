import itertools

import pytest

from swaps import catalogue
from swaps.catalogue import Product
from swaps.gate import Finding, judge


def product(text: str, tags=(), traces=()) -> Product:
    return Product("1", "Test", "Brand", (), text, frozenset(tags), frozenset(traces))


PLAIN = "Rice flour, sugar, salt"


def test_nothing_found_needs_a_list_to_read():
    assert judge(product(PLAIN), set())["milk"] == Finding.NOT_FOUND
    assert judge(product("A delicious snack"), set())["milk"] == Finding.UNKNOWN


@pytest.mark.parametrize(
    ("text", "tags", "traces", "suspected", "expected"),
    [
        (PLAIN + ", milk", (), (), set(), Finding.DECLARED),
        (PLAIN + ". Contains milk.", (), (), set(), Finding.DECLARED),
        (PLAIN, ("milk",), (), set(), Finding.DECLARED),
        (PLAIN, (), (), {"milk"}, Finding.SUSPECTED),
        (PLAIN + ". May contain milk.", (), (), set(), Finding.TRACES),
        (PLAIN, (), ("milk",), set(), Finding.TRACES),
        (PLAIN + ". May contain milk.", (), (), {"milk"}, Finding.SUSPECTED),
    ],
)
def test_each_kind_of_evidence(text, tags, traces, suspected, expected):
    assert judge(product(text, tags, traces), suspected)["milk"] == expected


def test_real_products_that_once_looked_fine():
    """Each of these was offered to a shopper who avoids the allergen in it."""
    products = {p.code: p for p in catalogue.load()}
    for code, allergen in {
        "9300652012217": "peanut",  # smooth peanut butter, label in French
        "9317772107259": "peanut",
        "9310072032092": "gluten",  # chocolate biscuits, label in French
        "00000231": "peanut",  # peanut butter with the ingredients of a protein shake
        "0955100575004": "soy",  # soy sauce whose text was cut short
    }.items():
        assert judge(products[code], set())[allergen] != Finding.NOT_FOUND, products[code].name


def test_taking_evidence_away_never_makes_a_product_unreadable_and_fine():
    """With no ingredient list, no mix of other facts can end in "not found"."""
    for tags, traces, suspected in itertools.product([(), ("milk",)], repeat=3):
        findings = judge(product("", tags, traces), set(suspected))
        assert Finding.NOT_FOUND not in findings.values()
