"""Read the "Contains milk, soy." statement that a manufacturer prints under the ingredients.

The statement is the closest thing to the truth in this data: the manufacturer knows the recipe,
and the Food Standards Code tells them what to declare. It is used in two ways. The app trusts it.
The evaluation hides it, asks each method to work from the ingredient list alone, and marks the
answers against it.
"""

import re
from dataclasses import dataclass, field

from .words import ALLERGENS

_NAMES = {name: key for key, allergen in ALLERGENS.items() for name in allergen.names}
_NAME = "|".join(
    re.escape(n).replace(r"\ ", r"[\s-]+") for n in sorted(_NAMES, key=len, reverse=True)
)
_START = re.compile(
    r"(?P<may>\bmay\s*(?:also\s+)?contains?|\bmay\s*be\s+present|\b(?:contains?\s+)?traces?\s+of"
    r"|\b(?:made|processed|produced|packed|manufactured)\s+(?:in|on)\b[^.]{0,60}?"
    r"\b(?:facilit(?:y|ies)|equipment|lines?|machinery|plant|factory|premises|site|kitchen|bakery"
    r"|environment|area)\b[^.]{0,60}?"
    r"\b(?:contain(?:s|ing)?|handles?|process(?:es)?|uses?|with))\b"
    r"|(?P<free>\bfree\s+from|\bdoes\s+not\s+contain|\bcontains?\s+no|\bno\s+added)\b"
    r"|(?P<contains>\bcontains?)\b",
    re.IGNORECASE | re.ASCII,
)
# Words that may stand between two names without ending the list.
_FILLER = re.compile(
    r"(?:\s|[,:;&/()\[\]*_\-–•]|\b(?:and|or|the|following|allergens?|ingredients?|cereals?|grains?|"
    r"containing|products?|derivatives?|other|added|sources?|of|from|seeds?|kernels?|"
    r"tree|as|found|traces?|also)\b)+",
    re.IGNORECASE | re.ASCII,
)
_ONE_NAME = re.compile(rf"(?P<name>{_NAME})(?:e?s)?\b", re.IGNORECASE | re.ASCII)
_LIST_ENDS = re.compile(
    r"[\s,)\]_*]*(?:$|[.;|]|\b(?:may|made|packed|packaged|produced|processed|manufactured|store|"
    r"storage|keep|product|contains?|traces?|nutrition|allerg\w*|suitable|best|ingredients)\b)",
    re.IGNORECASE | re.ASCII,
)
_HEADING = re.compile(
    r"\b(?:food\s+)?allerg(?:y|en|ens|ies)\b(?:\s+(?:advice|statement|information|warning|declaration))?",
    re.IGNORECASE | re.ASCII,
)


@dataclass
class Statement:
    contains: set[str] = field(default_factory=set)
    may_contain: set[str] = field(default_factory=set)
    quote: str = ""
    """What the manufacturer wrote, or an empty string when no statement was found."""
    before: str = ""
    """The text that comes before any allergy wording: the ingredient list on its own."""
    rest: str = ""
    """The whole text without its precautionary and free-from lists."""


def _read_list(text: str, start: int) -> tuple[list[str], int, int]:
    """Read allergen names from ``start``. Returns them, and where the names and fillers end."""
    found: list[str] = []
    end = position = start
    while True:
        filler = _FILLER.match(text, position)
        if filler:
            position = filler.end()
        name = _ONE_NAME.match(text, position)
        if not name:
            return found, end, position
        found.append(_NAMES[re.sub(r"[\s-]+", " ", name["name"].lower())])
        end = position = name.end()


def _depth(text: str) -> int:
    depth = 0
    for char in text:
        if char in "([{":
            depth += 1
        elif char in ")]}":
            depth = max(0, depth - 1)
    return depth


def read(text: str) -> Statement:
    result = Statement()
    quotes: list[str] = []
    ignored: list[tuple[int, int]] = []
    first = len(text)
    done = 0
    for start in _START.finditer(text):
        if start.start() < done:
            continue
        names, end, after = _read_list(text, start.end())
        if not names:
            continue
        if re.match("no", start[0], re.IGNORECASE):
            # "No added nuts, milk, soy" says nothing about the milk.
            first_name = _ONE_NAME.search(text, start.end())
            end = first_name.end()
        if start["may"] or start["free"]:
            if start["may"]:
                result.may_contain.update(names)
            ignored.append((start.start(), end))
        else:
            # "Cheese (contains milk)" describes one ingredient, and "chocolate contains milk
            # solids 22%" describes a recipe. Neither is about the whole product.
            ends = _LIST_ENDS.match(text, end) or _LIST_ENDS.match(text, after)
            if _depth(text[: start.start()]) or not ends:
                continue
            result.contains.update(names)
            quotes.append(text[start.start() : end].strip())
        first = min(first, start.start())
        done = end

    result.quote = " / ".join(quotes)
    heading = _HEADING.search(text)
    if heading:
        first = min(first, heading.start())
    result.before = " ".join(text[:first].split())

    position, kept = 0, []
    for cut_start, cut_end in ignored:
        kept.append(text[position:cut_start])
        position = cut_end
    kept.append(text[position:])
    result.rest = " ".join(" ".join(kept).split())
    return result
