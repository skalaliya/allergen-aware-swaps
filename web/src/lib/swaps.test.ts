import { describe, expect, it } from "vitest";
import { choose, conflicts, type Entry, search } from "./swaps";

const MILK = 1;
const EGG = 2;
const entry = (id: number, name: string, masks: Partial<Entry> = {}): Entry => ({
  id,
  name,
  brand: "Brand",
  declared: 0,
  suspected: 0,
  traces: 0,
  ...masks,
});
const bit = (n: number) => 1 << n;

describe("choosing swaps", () => {
  const plain = entry(0, "Plain");
  const milk = entry(1, "Milky", { declared: bit(MILK) });
  const maybe = entry(2, "Maybe milky", { suspected: bit(MILK) });
  const traces = entry(3, "Shared line", { traces: bit(MILK) });

  it("keeps the order and says why others are out", () => {
    const { offered, leftOut } = choose([milk, plain, maybe, traces], [MILK], false);
    expect(offered).toEqual([plain]);
    expect(leftOut.map((x) => x.conflicts[0]!.finding)).toEqual([
      "declared",
      "suspected",
      "traces",
    ]);
  });

  it("lets a shopper accept traces, and nothing worse", () => {
    const { offered } = choose([milk, maybe, traces], [MILK], true);
    expect(offered).toEqual([traces]);
  });

  it("ignores allergens the shopper did not pick", () => {
    expect(conflicts(milk, [EGG], false)).toEqual([]);
  });

  it("never offers more after a new allergen is added", () => {
    const shelf = [plain, milk, maybe, traces, entry(4, "Eggy", { declared: bit(EGG) })];
    const one = choose(shelf, [MILK], false).offered;
    const two = choose(shelf, [MILK, EGG], false).offered;
    expect(one).toEqual(expect.arrayContaining(two));
  });
});

it("finds every word in any order, short names first", () => {
  const shelf = [entry(0, "Dark choc chip cookies"), entry(1, "Choc chip cookies"), entry(2, "Chips")];
  expect(search(shelf, "cookies choc").map((e) => e.id)).toEqual([1, 0]);
  expect(search(shelf, "  ")).toEqual([]);
});
