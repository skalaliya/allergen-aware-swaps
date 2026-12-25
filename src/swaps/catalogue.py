"""The product snapshot: how it is cut from the Open Food Facts export, and how it is read."""

import gzip
import json
import re
import sys
from dataclasses import dataclass
from functools import cached_property
from importlib.resources import files
from pathlib import Path

from . import statement
from .text import tidy

SNAPSHOT = Path("data/products.jsonl.gz")
KEPT = (
    "code",
    "product_name",
    "brands",
    "categories_tags",
    "ingredients_text",
    "allergens_tags",
    "traces_tags",
)

# Everyday words from English food labels.
ENGLISH = frozenset(files(__package__).joinpath("english.txt").read_text("utf-8").split())
ENOUGH_ENGLISH = 0.4

# Open Food Facts tags for the allergen groups in allergens.toml.
TAGS = {
    "en:gluten": "gluten",
    "en:milk": "milk",
    "en:eggs": "egg",
    "en:soybeans": "soy",
    "en:peanuts": "peanut",
    "en:nuts": "tree_nut",
    "en:sesame-seeds": "sesame",
    "en:fish": "fish",
    "en:crustaceans": "shellfish",
    "en:molluscs": "shellfish",
    "en:sulphur-dioxide-and-sulphites": "sulphites",
    "en:lupin": "lupin",
}


def english_share(text: str) -> float:
    """The share of ingredients that hold at least one everyday English word.

    The Australian listings include labels in French, Thai and more. To an English word list,
    "cacahuètes" looks like nothing to worry about.
    """
    parts = [
        found
        for part in re.split(r"[,;:.()\[\]]", text.lower())
        if (found := re.findall(r"[^\W\d_]+", part)) and max(map(len, found)) >= 3
    ]
    return sum(not ENGLISH.isdisjoint(part) for part in parts) / max(1, len(parts))


@dataclass(frozen=True)
class Product:
    code: str
    name: str
    brand: str
    categories: tuple[str, ...]
    text: str
    tags: frozenset[str]
    trace_tags: frozenset[str]

    @cached_property
    def label(self) -> statement.Statement:
        return statement.read(self.text)

    @cached_property
    def readable(self) -> bool:
        """Can the word list judge this text? It has to be an ingredient list, and in English."""
        return self.text.count(",") >= 2 and english_share(self.text) >= ENOUGH_ENGLISH

    @property
    def ingredients(self) -> str:
        """What the model reads. Some labels open with the allergy wording, so skip past it."""
        return self.label.before if self.label.before.count(",") >= 2 else self.label.rest


def cut(lines, out: Path = SNAPSHOT) -> dict[str, int]:
    """Read the export as JSON lines and keep the Australian products."""
    counts = {"australian": 0, "with_ingredients": 0}
    rows = []
    for line in lines:
        # The export is 60 GB of text. Looking for the tag first saves parsing 98% of it.
        if '"en:australia"' not in line:
            continue
        row = json.loads(line)
        if "en:australia" not in (row.get("countries_tags") or []):
            continue
        counts["australian"] += 1
        if not (row.get("ingredients_text") or "").strip():
            continue
        counts["with_ingredients"] += 1
        rows.append({key: row.get(key) for key in KEPT})
    rows.sort(key=lambda r: r["code"])
    out.parent.mkdir(exist_ok=True)
    # No name or time in the gzip header, so that the same export always gives the same file.
    with out.open("wb") as raw, gzip.GzipFile("", "wb", fileobj=raw, mtime=0) as file:
        for row in rows:
            file.write((json.dumps(row, ensure_ascii=False) + "\n").encode())
    out.with_name("snapshot.json").write_text(json.dumps(counts, indent=2) + "\n")
    return counts


def _groups(tags: list[str] | None) -> frozenset[str]:
    return frozenset(TAGS[t] for t in tags or [] if t in TAGS)


def load(path: Path = SNAPSHOT) -> list[Product]:
    with gzip.open(path, "rt", encoding="utf-8") as file:
        rows = [json.loads(line) for line in file]
    products, seen = [], set()
    for row in rows:
        product = Product(
            code=row["code"],
            name=tidy(row["product_name"] or ""),
            brand=tidy((row["brands"] or "").split(",")[0]),
            categories=tuple(row["categories_tags"] or ()),
            text=tidy(row["ingredients_text"]),
            tags=_groups(row["allergens_tags"]),
            trace_tags=_groups(row["traces_tags"]),
        )
        key = (product.name.lower(), product.text.lower())
        if key not in seen:
            seen.add(key)
            products.append(product)
    return products


if __name__ == "__main__":
    print(cut(sys.stdin))
