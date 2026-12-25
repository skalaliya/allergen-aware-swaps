// The word list, and matching it against ingredient text. src/swaps/words.py does the same in
// Python, and parity.test.ts holds the two together.

export interface WordSpec {
  label: string;
  names: string[];
  words: string[];
  codes: string[];
  not: string[];
}
export type WordFile = Record<string, WordSpec>;

export interface Hit {
  allergen: string;
  word: string;
  start: number;
  end: number;
}

export function anyOf(phrases: string[]): string {
  return [...new Set(phrases)]
    .sort((a, b) => b.length - a.length || (a < b ? -1 : 1))
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", "[\\s-]+"))
    .join("|");
}

export type Finder = (text: string) => Hit[];

export function makeFinder(file: WordFile): Finder {
  const patterns = Object.entries(file).flatMap(([allergen, spec]) => {
    // The exceptions come first, so "coconut milk" is consumed whole.
    const words = new RegExp(
      `\\b(?:(?<skip>(?:${anyOf(spec.not)})(?!\\s+range))|(?<word>${anyOf(spec.words)}))(?:e?s)?\\b`,
      "gi",
    );
    const all = [{ allergen, pattern: words }];
    if (spec.codes.length) {
      const codes = new RegExp(
        `(?<![\\d.$])(?:\\be\\s?)?(?<word>${spec.codes.join("|")})` +
          `(?![\\d.]*\\s*(?:g|mg|ml|kj|kcal|cal|mm|%)\\b)(?!\\d)`,
        "gi",
      );
      all.push({ allergen, pattern: codes });
    }
    return all;
  });

  return (text) => {
    const hits: Hit[] = [];
    for (const { allergen, pattern } of patterns) {
      for (const match of text.matchAll(pattern)) {
        const word = match.groups?.word;
        if (!word) continue;
        const start = match.index + match[0].indexOf(word);
        hits.push({ allergen, word: word.toLowerCase(), start, end: start + word.length });
      }
    }
    return hits.sort((a, b) => a.start - b.start || (a.allergen < b.allergen ? -1 : 1));
  };
}
