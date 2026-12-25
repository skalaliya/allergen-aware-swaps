import { useMemo, useState } from "react";
import type { Shop } from "./data";
import { Evidence } from "./Evidence";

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
    const scores = shop.predict(statement.before);
    return avoid.map((bit) => {
      const key = shop.keys[bit]!;
      const score = scores[key];
      let answer = "Not found";
      let state = "none";
      if (named.has(key)) [answer, state] = ["Named on the label", "declared"];
      else if (score !== undefined && score >= shop.threshold)
        [answer, state] = ["Not named, but the model suspects it", "suspected"];
      else if (statement.mayContain.includes(key) && !acceptTraces)
        [answer, state] = ["May contain", "traces"];
      return { key, label: shop.labels[bit]!, answer, state, score };
    });
  }, [text, shop, avoid, acceptTraces]);

  const enough = (text.match(/,/g)?.length ?? 0) >= 2;

  return (
    <>
      <label className="search">
        Paste an ingredient list
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {!enough && <p className="quiet">That is too short to judge. Paste the whole list.</p>}
      {enough && (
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
