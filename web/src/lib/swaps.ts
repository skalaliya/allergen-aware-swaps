// Choosing swaps: which look-alikes can be offered, and why the others cannot.

export type Finding = "declared" | "suspected" | "traces" | "not found";

export interface Entry {
  id: number;
  name: string;
  brand: string;
  declared: number;
  suspected: number;
  traces: number;
}
export type IndexRow = [string, string, number, number, number];

export interface Detail {
  code: string;
  text: string;
  tags: string[];
  similar: number[];
}

export const toEntries = (rows: IndexRow[]): Entry[] =>
  rows.map(([name, brand, declared, suspected, traces], id) => ({
    id,
    name,
    brand,
    declared,
    suspected,
    traces,
  }));

export function findingFor(entry: Entry, bit: number): Finding {
  const mask = 1 << bit;
  if (entry.declared & mask) return "declared";
  if (entry.suspected & mask) return "suspected";
  if (entry.traces & mask) return "traces";
  return "not found";
}

export interface Conflict {
  bit: number;
  finding: Finding;
}

/** What stops this product from being offered to somebody who avoids these allergens. */
export function conflicts(entry: Entry, avoid: number[], acceptTraces: boolean): Conflict[] {
  return avoid
    .map((bit) => ({ bit, finding: findingFor(entry, bit) }))
    .filter(({ finding }) => finding !== "not found" && !(acceptTraces && finding === "traces"));
}

export interface Choice {
  offered: Entry[];
  leftOut: { entry: Entry; conflicts: Conflict[] }[];
}

export function choose(
  similar: Entry[],
  avoid: number[],
  acceptTraces: boolean,
  limit = 6,
): Choice {
  const choice: Choice = { offered: [], leftOut: [] };
  for (const entry of similar) {
    const found = conflicts(entry, avoid, acceptTraces);
    if (found.length) {
      choice.leftOut.push({ entry, conflicts: found });
    } else if (choice.offered.length < limit) {
      choice.offered.push(entry);
    }
    // Stop once the shelf is full. Products further down were never in the running.
    if (choice.offered.length === limit) break;
  }
  return choice;
}

export function search(entries: Entry[], query: string, limit = 8): Entry[] {
  const wanted = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!wanted.length) return [];
  const matches = entries.filter((e) => {
    const text = `${e.name} ${e.brand}`.toLowerCase();
    return wanted.every((w) => text.includes(w));
  });
  // Short names first: "Vegemite" before "Vegemite and cheese scrolls 6 pack".
  return matches.sort((a, b) => a.name.length - b.name.length || a.id - b.id).slice(0, limit);
}
