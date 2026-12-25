import { useEffect, useState } from "react";
import { openResults, type Results } from "./data";

const NAMES: Record<string, string> = {
  "no check": "No check",
  "database tags": "Database allergen tags",
  "word list": "Word list",
  model: "Model",
  "word list and model": "Word list and model",
};
const count = (n: number) => n.toLocaleString("en-AU");
const percent = (share: number) => `${(share * 100).toFixed(1)}%`;

export function Proof() {
  const [results, setResults] = useState<Results>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    openResults().then(setResults, () => setFailed(true));
  }, []);
  if (failed) return <p role="alert">The results did not load. Reload the page to try again.</p>;
  if (!results) return <p className="quiet">Loading the results…</p>;

  const { swaps, detection, coverage, test } = results;
  const worst = Math.max(...Object.values(swaps).map((s) => s.harmful_per_1000));
  const rate = (method: string, allergen: string) =>
    swaps[method]!.harmful_per_1000_by_allergen[allergen]!.toFixed(0);
  return (
    <article className="proof">
      <h1>Does a swap add the allergen?</h1>
      <p>
        {count(test.products)} products print a “Contains” statement. Each was swapped for its
        closest match, on behalf of a shopper who avoids something the first product does not
        contain. The statement was used only to mark the answer. It was hidden from every method except
        the database tags, which were probably made with it in view.
      </p>
      <h2>Swaps that added the allergen, per 1,000 offered</h2>
      <table className="bars">
        <tbody>
          {Object.entries(swaps).map(([name, s]) => (
            <tr key={name}>
              <th scope="row">{NAMES[name]}</th>
              <td>
                <i style={{ width: `${(s.harmful_per_1000 / worst) * 100}%` }} />
              </td>
              <td className="number">{s.harmful_per_1000.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        This is an average over ten allergens, and most products contain none of the rarer ones. For
        a shopper who avoids soy it is {rate("no check", "soy")} with no check and{" "}
        {rate("word list and model", "soy")} with both. For milk it is {rate("no check", "milk")} and{" "}
        {rate("word list and model", "milk")}.
      </p>
      <h2>Allergens missed when reading only the ingredients</h2>
      <table className="numbers">
        <thead>
          <tr>
            <th>Method</th>
            <th>Found</th>
            <th>95% range</th>
            <th>Missed</th>
            <th>False alarms</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(detection).map(([name, d]) => (
            <tr key={name}>
              <th scope="row">{NAMES[name]}</th>
              <td>{percent(1 - d.missed / d.declared)}</td>
              <td>
                {percent(d.recall_95[0])} to {percent(d.recall_95[1])}
              </td>
              <td>
                {count(d.missed)} of {count(d.declared)}
              </td>
              <td>
                {count(d.false_alarms)} ({percent(d.false_alarm_rate)})
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>What it cannot do</h2>
      <p>
        Of {count(coverage.australian!)} Australian products in the database, only{" "}
        {count(coverage.with_ingredients!)} have any ingredient text. The rest cannot be judged, so
        they are never offered. A swap that passes every check can still be wrong: some labels name
        an allergen only in the “Contains” line, and that line is missing from most records.
      </p>
    </article>
  );
}
