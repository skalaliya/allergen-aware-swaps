import { useMemo, useState } from "react";
import type { Shop } from "./data";
import { Evidence } from "./Evidence";
import { ingredientsOf } from "./lib/readable";

// A real one, spelling mistakes included: this is what a phone photo of a packet turns into.
const EXAMPLE =
  "Sugar, Vegetable Oil (Palm Oil), Hazeluts (13%), Low Fat Cocoa Powder (7%), Skimmed Milk " +
  "Powder, Whey Powder, Lactose, Vegetable Emulsifier (322 Sunflower), Natural Vanilla Flavour.";

interface Props {
  shop: Shop;
  avoid: number[];
  acceptTraces: boolean;
}

export function Label({ shop, avoid, acceptTraces }: Props) {
  const [text, setText] = useState(EXAMPLE);
  const rows = useMemo(() => {
    const clean = text.replaceAll("_", " ").replace(/\s+/g, " ").trim();
    const statement = shop.read(clean);
    const named = new Set([
      ...statement.contains,
      ...shop.find(statement.rest).map((h) => h.allergen),
    ]);
    const scores = shop.predict(ingredientsOf(statement));
    return avoid.map((bit) => {
      const key = shop.keys[bit]!;
      const score = scores[key];
      let answer = "Not found";
      let state = "none";
      if (named.has(key)) [answer, state] = ["Named on the label", "declared"];
      else if (score !== undefined && score >= shop.threshold)
        [answer, state] = ["Not named, but the model suspects it", "suspected"];
      else if (statement.mayContain.includes(key))
        [answer, state] = [acceptTraces ? "May contain (you accept this)" : "May contain", "traces"];
      return { key, label: shop.labels[bit]!, answer, state, score };
    });
  }, [text, shop, avoid, acceptTraces]);

  const readable = shop.readable(text);

  return (
    <>
      <h1 className="only-heard">Read a label</h1>
      <label className="search">
        Paste an ingredient list
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {!readable && (
        <p role="status">
          This cannot be judged. It needs at least three ingredients, separated by commas, in English.
        </p>
      )}
      {readable && (
        <>
          <table className="reading">
            <thead>
              <tr>
                <th>You avoid</th>
                <th>On this label</th>
                <th>Model score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} data-finding={row.state}>
                  <th scope="row">{row.label}</th>
                  <td>{row.answer}</td>
                  <td>{row.score === undefined ? "Not learned" : `${Math.round(row.score * 100)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="quiet">Pick something you avoid above.</p>}
          <Evidence shop={shop} text={text} avoid={avoid} />
          <p className="quiet">
            The model runs on your device. It was trained on labels where the manufacturer states
            the allergens, and it catches misspelled words that a word list cannot.
          </p>
        </>
      )}
    </>
  );
}
