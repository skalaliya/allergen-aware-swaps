"""The allergen word list, and matching it against ingredient text."""

import re
import tomllib
from dataclasses import dataclass
from functools import cached_property
from importlib.resources import files


@dataclass(frozen=True)
class Hit:
    allergen: str
    word: str
    start: int
    end: int


def _any_of(phrases: list[str]) -> str:
    longest_first = sorted(set(phrases), key=lambda p: (-len(p), p))
    return "|".join(re.escape(p).replace(r"\ ", r"[\s-]+") for p in longest_first)


class Allergen:
    def __init__(self, key: str, spec: dict):
        self.key = key
        self.label: str = spec["label"]
        self.names: list[str] = spec["names"]
        self.words: list[str] = spec["names"] + spec["words"]
        self.codes: list[str] = spec.get("codes", [])
        self.exceptions: list[str] = spec["not"]

    @cached_property
    def pattern(self) -> re.Pattern:
        # The exceptions come first in the alternation, so "coconut milk" is consumed whole and
        # its "milk" is never looked at. "Egg free range" is about hens, not about being egg free.
        return re.compile(
            rf"\b(?:(?P<skip>(?:{_any_of(self.exceptions)})(?!\s+range))|(?P<word>{_any_of(self.words)}))(?:e?s)?\b",
            re.IGNORECASE | re.ASCII,
        )

    @cached_property
    def code_pattern(self) -> re.Pattern | None:
        # 220 is sulphur dioxide in "preservative (220)" and a weight in "220 g".
        if not self.codes:
            return None
        return re.compile(
            rf"(?<![\d.$])(?:\be\s?)?(?P<word>{'|'.join(self.codes)})"
            r"(?![\d.]*\s*(?:g|mg|ml|kj|kcal|cal|mm|%)\b)(?!\d)",
            re.IGNORECASE | re.ASCII,
        )

    def find(self, text: str) -> list[Hit]:
        patterns = [p for p in (self.pattern, self.code_pattern) if p]
        return [
            Hit(self.key, m["word"].lower(), m.start("word"), m.end("word"))
            for pattern in patterns
            for m in pattern.finditer(text)
            if m["word"]
        ]


ALLERGENS: dict[str, Allergen] = {
    key: Allergen(key, spec)
    for key, spec in tomllib.loads(
        files(__package__).joinpath("allergens.toml").read_text("utf-8")
    ).items()
}


def find(text: str) -> list[Hit]:
    """Every allergen word in the text, in reading order."""
    hits = [hit for allergen in ALLERGENS.values() for hit in allergen.find(text)]
    return sorted(hits, key=lambda h: (h.start, h.allergen))
