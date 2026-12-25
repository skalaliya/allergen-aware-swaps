import type { ReactNode } from "react";
import type { Shop } from "./data";

/** The label text, with every word that names an avoided allergen marked. */
export function Evidence({ shop, text, avoid }: { shop: Shop; text: string; avoid: number[] }) {
  const keys = new Set(avoid.map((bit) => shop.keys[bit]));
  const parts: ReactNode[] = [];
  let position = 0;
  for (const hit of shop.find(text)) {
    if (!keys.has(hit.allergen) || hit.start < position) continue;
    parts.push(text.slice(position, hit.start));
    parts.push(
      <mark key={hit.start} title={shop.labels[shop.keys.indexOf(hit.allergen)]}>
        {text.slice(hit.start, hit.end)}
      </mark>,
    );
    position = hit.end;
  }
  parts.push(text.slice(position));
  return <p className="ingredients">{parts}</p>;
}
