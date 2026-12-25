"""Tidy ingredient text before anything reads it."""

import html
import re


def tidy(raw: str) -> str:
    # Contributors mark allergens as _milk_. An underscore counts as a letter in a regular
    # expression, so "_milk_" would not match the word "milk".
    text = html.unescape(html.unescape(raw)).replace("_", " ")
    text = re.sub(r"[*•·]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()
