// The label reader exists twice: in Python, where it is evaluated, and here, where it is used.
// A wrong answer in either copy fails this test.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeModel } from "./lib/model";
import { englishShare, ingredientsOf, isReadable } from "./lib/readable";
import { makeReader } from "./lib/statement";
import { makeFinder } from "./lib/words";

const load = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const wordFile = load("public/data/words.json");
const read = makeReader(wordFile);
const find = makeFinder(wordFile);
const predict = makeModel(load("public/data/model.json"));

const english = new Set<string>(load("public/data/english.json"));

interface Case {
  text: string;
  contains: string[];
  mayContain: string[];
  before: string;
  ingredients: string;
  words: [string, string][];
  scores: number[];
}
const cases: Case[] = load("src/fixtures/parity.json");

describe("the browser agrees with Python on real labels", () => {
  it("has labels to compare", () => expect(cases.length).toBe(400));

  it("reads the same statements", () => {
    for (const c of cases) {
      const { contains, mayContain, before } = read(c.text);
      expect({ contains, mayContain, before }, c.text).toEqual({
        contains: c.contains,
        mayContain: c.mayContain,
        before: c.before,
      });
    }
  });

  it("finds the same words", () => {
    for (const c of cases) {
      const found = find(read(c.text).rest).map((h) => [h.allergen, h.word]);
      expect(found, c.text).toEqual(c.words);
    }
  });

  it("gives the same model scores to within one part in a thousand", () => {
    for (const c of cases) {
      const ingredients = ingredientsOf(read(c.text));
      expect(ingredients).toBe(c.ingredients);
      Object.values(predict(ingredients)).forEach((score, i) =>
        expect(Math.abs(score - c.scores[i]!), c.text).toBeLessThan(0.001),
      );
    }
  });

  it("agrees that all of them can be read", () => {
    for (const c of cases) expect(isReadable(c.text, english), c.text).toBe(true);
  });

  it("does not pretend to read French", () => {
    const french = "Cacahuètes fraîchement grillées (90%), sucre, huile végétale, sel";
    expect(englishShare(french, english)).toBe(0);
    expect(isReadable(french, english)).toBe(false);
  });
});
