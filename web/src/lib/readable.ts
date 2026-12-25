// Can the word list judge this text? src/swaps/catalogue.py explains the rule and tests it against
// the French and Thai labels in the data.

const ENOUGH_ENGLISH = 0.4;
const commas = (text: string) => text.match(/,/g)?.length ?? 0;

export function englishShare(text: string, english: Set<string>): number {
  const parts = text
    .toLowerCase()
    .split(/[,;:.()[\]]/)
    .map((part) => part.match(/\p{L}+/gu) ?? [])
    .filter((found) => found.some((word) => word.length >= 3));
  const known = parts.filter((part) => part.some((word) => english.has(word)));
  return known.length / Math.max(1, parts.length);
}

export const isReadable = (text: string, english: Set<string>) =>
  commas(text) >= 2 && englishShare(text, english) >= ENOUGH_ENGLISH;

/** What the model reads. Some labels open with the allergy wording, so skip past it. */
export const ingredientsOf = ({ before, rest }: { before: string; rest: string }) =>
  commas(before) >= 2 ? before : rest;
