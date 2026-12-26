import { useEffect, useState } from "react";
import { openShop, type Shop } from "./data";
import { Label } from "./Label";
import { Proof } from "./Proof";
import { Swap } from "./Swap";

const PAGES = { swap: "Find a swap", label: "Read a label", proof: "How well it works" } as const;
type Page = keyof typeof PAGES;

const pageFromHash = (): Page => {
  const name = location.hash.slice(1);
  return name in PAGES ? (name as Page) : "swap";
};

export function App() {
  const [shop, setShop] = useState<Shop>();
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState<Page>(pageFromHash);
  const [avoid, setAvoid] = useState<number[]>([1]);
  const [acceptTraces, setAcceptTraces] = useState(false);

  useEffect(() => {
    openShop().then(setShop, () => setFailed(true));
    const follow = () => setPage(pageFromHash());
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  const toggle = (bit: number) =>
    setAvoid((now) => (now.includes(bit) ? now.filter((b) => b !== bit) : [...now, bit]));

  return (
    <>
      <header>
        <p className="brand">
          <span>Swaps</span> that check the label
        </p>
        <nav aria-label="Pages">
          {Object.entries(PAGES).map(([key, name]) => (
            <a key={key} href={`#${key}`} aria-current={page === key ? "page" : undefined}>
              {name}
            </a>
          ))}
        </nav>
      </header>
      <p className="warning">
        A portfolio project, not a shopping or medical tool. Recipes change and this data has gaps.
        Always read the label on the packet.
      </p>
      <main>
        {failed && <p role="alert">The product list did not load. Reload the page to try again.</p>}
        {!shop && !failed && <p className="quiet">Loading Australian products…</p>}
        {shop && page !== "proof" && (
          <fieldset className="avoid">
            <legend>I avoid</legend>
            {shop.labels.map((label, bit) => (
              <label key={label}>
                <input
                  type="checkbox"
                  checked={avoid.includes(bit)}
                  onChange={() => toggle(bit)}
                />
                <span>{label}</span>
              </label>
            ))}
            <label className="traces">
              <input
                type="checkbox"
                checked={acceptTraces}
                onChange={(e) => setAcceptTraces(e.target.checked)}
              />
              <span>“May contain” is fine for me</span>
            </label>
          </fieldset>
        )}
        {shop && page === "swap" && <Swap {...{ shop, avoid, acceptTraces }} />}
        {shop && page === "label" && <Label {...{ shop, avoid, acceptTraces }} />}
        {page === "proof" && <Proof />}
      </main>
      <footer>
        Made by <a href="https://github.com/skalaliya">Sam Kalaliya</a>.{" "}
        <a href="https://github.com/skalaliya/allergen-aware-swaps">Code and method</a>. Product
        data © <a href="https://openfoodfacts.org">Open Food Facts</a> contributors, under the{" "}
        <a href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database Licence</a>. What you
        avoid and what you paste stay in this browser. No cookies, no analytics.{" "}
        <a href="https://github.com/skalaliya/allergen-aware-swaps#privacy">Privacy</a>
      </footer>
    </>
  );
}
