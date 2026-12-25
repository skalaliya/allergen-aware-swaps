"""Decide what is known about one product and one allergen.

There is no "safe" here. The best answer is that nothing was found, and only a product with a
readable ingredient list can earn it. Missing data is never good news.
"""

from enum import StrEnum

from . import words
from .catalogue import Product
from .words import ALLERGENS


class Finding(StrEnum):
    DECLARED = "declared"  # the label, the ingredient list or the database names it
    SUSPECTED = "suspected"  # only the product name or the model points to it
    TRACES = "traces"  # the label says "may contain"
    UNKNOWN = "unknown"  # there is no ingredient list to read
    NOT_FOUND = "not found"


def judge(product: Product, suspected: set[str]) -> dict[str, Finding]:
    """``suspected`` holds the allergens that the model scored above its threshold."""
    named = {hit.allergen for hit in words.find(product.label.rest)}
    # "Soy sauce" whose ingredient text was cut short is still soy sauce.
    suspected = suspected | {hit.allergen for hit in words.find(product.name)}
    declared = named | product.label.contains | product.tags
    traces = product.label.may_contain | product.trace_tags
    result = {}
    for key in ALLERGENS:
        if key in declared:
            result[key] = Finding.DECLARED
        elif key in suspected:
            result[key] = Finding.SUSPECTED
        elif key in traces:
            result[key] = Finding.TRACES
        elif not product.readable:
            result[key] = Finding.UNKNOWN
        else:
            result[key] = Finding.NOT_FOUND
    return result
