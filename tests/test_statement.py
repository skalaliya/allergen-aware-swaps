from swaps.statement import read


def test_a_usual_label():
    label = read(
        "Sugar, cocoa butter, flavour. Contains: Milk, Soy. May contain peanuts, tree nuts."
    )
    assert label.contains == {"milk", "soy"}
    assert label.may_contain == {"peanut", "tree_nut"}
    assert label.quote == "Contains: Milk, Soy"
    assert label.before == "Sugar, cocoa butter, flavour."


def test_a_statement_about_one_ingredient_is_not_about_the_product():
    assert not read("Corn, cheese powder (contains milk), salt").quote


def test_a_recipe_minimum_is_not_a_statement():
    assert not read("Milk chocolate contains milk solids 22%, cocoa solids 25%").quote


def test_a_list_split_into_sentences():
    label = read("Flour, water. Contains Wheat, Contains Sesame, Contains Soy")
    assert label.contains == {"gluten", "sesame", "soy"}


def test_shared_equipment_is_a_trace():
    label = read("Oats, honey. Contains oats. Made on equipment that also processes sesame.")
    assert label.contains == {"gluten"}
    assert label.may_contain == {"sesame"}


def test_free_from_is_not_contains():
    label = read("Rice, salt. Contains soy. Free from gluten, milk and egg.")
    assert label.contains == {"soy"}
    assert "gluten" not in label.rest


def test_nothing_after_the_first_allergy_wording_reaches_the_evaluation():
    text = "Rice, sugar, oil. Allergen information: milk is handled here. Contains egg."
    assert read(text).before == "Rice, sugar, oil."


def test_text_without_a_statement_is_kept_whole():
    label = read("Rice, sugar, oil")
    assert not label.quote and label.before == label.rest == "Rice, sugar, oil"


def test_wording_that_must_not_hide_an_ingredient():
    assert not read("Made in Australia with milk, wheat flour, egg").may_contain
    assert "milk" in read("Sugar, no added nuts, milk, soy").rest
    shared = read("Rice. Made on equipment that also processes milk.")
    assert shared.may_contain == {"milk"}
