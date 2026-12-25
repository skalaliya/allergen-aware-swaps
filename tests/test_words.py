import pytest

from swaps import words


def found(text: str) -> set[str]:
    return {hit.allergen for hit in words.find(text)}


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Wheat Flour, Butter, Free Range Eggs", {"gluten", "milk", "egg"}),
        ("coconut milk, cocoa butter, cream of tartar", set()),
        ("Coconut milk (contains milk protein)", {"milk"}),
        ("buckwheat, nutmeg, eggplant, butternut pumpkin", set()),
        ("peanut butter", {"peanut"}),
        ("butter, peanut butter", {"milk", "peanut"}),
        ("oyster mushrooms", set()),
        ("oyster sauce", {"shellfish"}),
        ("roasted cashews and pine-nuts", {"tree_nut"}),
        ("maltodextrin (corn)", set()),
        ("barley malt extract", {"gluten"}),
        ("gluten free soy sauce", {"soy"}),
    ],
)
def test_words_and_the_phrases_that_only_look_like_them(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("preservative (220)", {"sulphites"}),
        ("preservatives (202, 223)", {"sulphites"}),
        ("preservative E220", {"sulphites"}),
        ("net weight 220 g", set()),
        ("energy 223kJ", set()),
        ("colour (1220)", set()),
    ],
)
def test_additive_numbers_are_not_weights(text, expected):
    assert found(text) == expected


def test_a_hit_points_at_the_word():
    text = "Sugar, Whey Powder"
    (hit,) = words.find(text)
    assert text[hit.start : hit.end] == "Whey"
