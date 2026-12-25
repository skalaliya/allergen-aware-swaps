import json

from swaps import catalogue


def row(**changes) -> str:
    base = {
        "code": "9300000000001",
        "product_name": "Plain crackers",
        "brands": "Acme, Other",
        "categories_tags": ["en:snacks", "en:crackers"],
        "countries_tags": ["en:australia"],
        "ingredients_text": "_Wheat_ flour, oil, salt",
        "allergens_tags": ["en:gluten", "en:orange"],
        "traces_tags": [],
        "nutriments": {"salt": 1},
    }
    return json.dumps(base | changes)


def test_cut_and_load(tmp_path):
    out = tmp_path / "products.jsonl.gz"
    lines = [
        row(),
        row(code="2"),  # the same product entered twice
        row(code="3", product_name="Rice crackers", ingredients_text=" "),
        row(code="4", countries_tags=["en:france"]),
        row(code="5", countries_tags=["en:france"], brands='sold in "en:australia"'),
    ]
    counts = catalogue.cut(lines, out)
    assert counts == {"australian": 3, "with_ingredients": 2}

    (product,) = catalogue.load(out)
    assert product.text == "Wheat flour, oil, salt"
    assert product.brand == "Acme"
    assert product.tags == {"gluten"}


def test_the_same_export_gives_the_same_file(tmp_path):
    first, second = tmp_path / "a.gz", tmp_path / "b.gz"
    catalogue.cut([row(), row(code="2")], first)
    catalogue.cut([row(code="2"), row()], second)
    assert first.read_bytes() == second.read_bytes()
