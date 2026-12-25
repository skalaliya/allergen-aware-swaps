import { makeModel, type ModelFile } from "./lib/model";
import { isReadable } from "./lib/readable";
import { makeReader } from "./lib/statement";
import { type Detail, type Entry, type IndexRow, toEntries } from "./lib/swaps";
import { makeFinder, type WordFile } from "./lib/words";

const SHARDS = 64;

async function json<T>(path: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${path}`);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json() as Promise<T>;
}

export interface Shop {
  entries: Entry[];
  keys: string[];
  labels: string[];
  threshold: number;
  find: ReturnType<typeof makeFinder>;
  read: ReturnType<typeof makeReader>;
  predict: ReturnType<typeof makeModel>;
  readable: (text: string) => boolean;
  detail: (id: number) => Promise<Detail>;
}

export async function openShop(): Promise<Shop> {
  const [rows, words, model, english] = await Promise.all([
    json<IndexRow[]>("index.json"),
    json<WordFile>("words.json"),
    json<ModelFile>("model.json"),
    json<string[]>("english.json"),
  ]);
  const known = new Set(english);
  const shards = new Map<number, Promise<Record<string, Detail>>>();
  return {
    entries: toEntries(rows),
    keys: Object.keys(words),
    labels: Object.values(words).map((w) => w.label),
    threshold: model.threshold,
    find: makeFinder(words),
    read: makeReader(words),
    predict: makeModel(model),
    readable: (text) => isReadable(text, known),
    detail: async (id) => {
      const number = id % SHARDS;
      if (!shards.has(number)) shards.set(number, json(`products/${number}.json`));
      try {
        return (await shards.get(number)!)[id]!;
      } catch (error) {
        shards.delete(number); // so that the next try asks again
        throw error;
      }
    },
  };
}

export interface Results {
  coverage: Record<string, number>;
  test: { products: number; brand_groups: number };
  detection: Record<
    string,
    {
      declared: number;
      missed: number;
      recall: number;
      recall_95: [number, number];
      false_alarms: number;
      false_alarm_rate: number;
    }
  >;
  swaps: Record<
    string,
    { offered: number; offered_share: number; harmful: number; harmful_per_1000: number; harmful_per_1000_by_allergen: Record<string, number> }
  >;
}

export const openResults = () => json<Results>("results.json");
