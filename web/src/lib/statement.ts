// Reads "Contains milk, soy. May contain nuts." from the end of a label.
// The reasons behind each rule are in src/swaps/statement.py, which this follows line by line.

import { anyOf, type WordFile } from "./words";

export interface Statement {
  contains: string[];
  mayContain: string[];
  before: string;
  rest: string;
}

const START =
  /(?<may>\bmay\s*(?:also\s+)?contains?|\bmay\s*be\s+present|\b(?:contains?\s+)?traces?\s+of|\b(?:made|processed|produced|packed|manufactured)\s+(?:in|on)\b[^.]{0,60}?\b(?:facilit(?:y|ies)|equipment|lines?|machinery|plant|factory|premises|site|kitchen|bakery|environment|area)\b[^.]{0,60}?\b(?:contain(?:s|ing)?|handles?|process(?:es)?|uses?|with))\b|(?<free>\bfree\s+from|\bdoes\s+not\s+contain|\bcontains?\s+no|\bno\s+added)\b|(?<contains>\bcontains?)\b/gi;
const FILLER =
  /(?:\s|[,:;&/()[\]*_\-–•]|\b(?:and|or|the|following|allergens?|ingredients?|cereals?|grains?|containing|products?|derivatives?|other|added|sources?|of|from|seeds?|kernels?|tree|as|found|traces?|also)\b)+/iy;
const LIST_ENDS =
  /[\s,)\]_*]*(?:$|[.;|]|\b(?:may|made|packed|packaged|produced|processed|manufactured|store|storage|keep|product|contains?|traces?|nutrition|allerg\w*|suitable|best|ingredients)\b)/iy;
const HEADING =
  /\b(?:food\s+)?allerg(?:y|en|ens|ies)\b(?:\s+(?:advice|statement|information|warning|declaration))?/i;

function matchAt(pattern: RegExp, text: string, position: number): RegExpExecArray | null {
  pattern.lastIndex = position;
  return pattern.exec(text);
}

function depth(text: string): number {
  let open = 0;
  for (const char of text) {
    if ("([{".includes(char)) open += 1;
    else if (")]}".includes(char)) open = Math.max(0, open - 1);
  }
  return open;
}

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

export function makeReader(file: WordFile): (text: string) => Statement {
  const allergenOf = new Map(
    Object.entries(file).flatMap(([key, spec]) => spec.names.map((n) => [n, key] as const)),
  );
  const oneName = new RegExp(`(?<name>${anyOf([...allergenOf.keys()])})(?:e?s)?\\b`, "iy");

  function readList(text: string, start: number) {
    const found: string[] = [];
    let end = start;
    let position = start;
    for (;;) {
      const filler = matchAt(FILLER, text, position);
      if (filler) position += filler[0].length;
      const name = matchAt(oneName, text, position);
      if (!name) return { found, end, after: position };
      const key = allergenOf.get(name.groups!.name!.toLowerCase().replace(/[\s-]+/g, " "));
      if (key) found.push(key);
      end = position = position + name[0].length;
    }
  }

  function firstName(text: string, start: number): number {
    const filler = matchAt(FILLER, text, start);
    const position = start + (filler?.[0].length ?? 0);
    return position + (matchAt(oneName, text, position)?.[0].length ?? 0);
  }

  return (text) => {
    const contains = new Set<string>();
    const mayContain = new Set<string>();
    const ignored: [number, number][] = [];
    let first = text.length;
    let done = 0;
    for (const start of text.matchAll(START)) {
      if (start.index < done) continue;
      const from = start.index + start[0].length;
      const list = readList(text, from);
      const { found, after } = list;
      let { end } = list;
      if (!found.length) continue;
      if (/^no/i.test(start[0])) end = firstName(text, from);
      if (start.groups!.may || start.groups!.free) {
        if (start.groups!.may) found.forEach((key) => mayContain.add(key));
        ignored.push([start.index, end]);
      } else {
        const ends = matchAt(LIST_ENDS, text, end) ?? matchAt(LIST_ENDS, text, after);
        if (depth(text.slice(0, start.index)) || !ends) continue;
        found.forEach((key) => contains.add(key));
      }
      first = Math.min(first, start.index);
      done = end;
    }
    first = Math.min(first, HEADING.exec(text)?.index ?? first);

    let position = 0;
    const kept: string[] = [];
    for (const [from, to] of ignored) {
      kept.push(text.slice(position, from));
      position = to;
    }
    kept.push(text.slice(position));
    return {
      contains: [...contains].sort(),
      mayContain: [...mayContain].sort(),
      before: squash(text.slice(0, first)),
      rest: squash(kept.join(" ")),
    };
  };
}
