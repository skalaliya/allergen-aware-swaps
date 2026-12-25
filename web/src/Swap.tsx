import { useEffect, useState } from "react";
import type { Shop } from "./data";
import { Evidence } from "./Evidence";
import { type Conflict, choose, conflicts, type Detail, search } from "./lib/swaps";

const WHY: Record<Conflict["finding"], string> = {
  declared: "contains",
  suspected: "probably contains",
  traces: "may contain",
  "not found": "",
};

// Something to look at before the visitor types.
const EXAMPLE = "Creamy Pesto Mayonnaise";

interface Props {
  shop: Shop;
  avoid: number[];
  acceptTraces: boolean;
}

export function Swap({ shop, avoid, acceptTraces }: Props) {
  const [picked, setPicked] = useState(() => shop.entries.find((e) => e.name === EXAMPLE));
  const [query, setQuery] = useState(picked?.name ?? "");
  const [detail, setDetail] = useState<Detail>();

  useEffect(() => {
    setDetail(undefined);
    if (!picked) return;
    let current = true;
    shop.detail(picked.id).then((d) => current && setDetail(d));
    return () => {
      current = false;
    };
  }, [shop, picked]);

  const describe = (found: Conflict[]) =>
    found.map((c) => `${WHY[c.finding]} ${shop.labels[c.bit]!.toLowerCase()}`).join(", ");

  const matches = picked ? [] : search(shop.entries, query);
  const choice =
    detail && choose(detail.similar.map((id) => shop.entries[id]!), avoid, acceptTraces);
  const own = picked ? conflicts(picked, avoid, acceptTraces) : [];
  // The database sometimes lists an allergen that the ingredient text does not mention.
  const inText = new Set(detail && shop.find(detail.text).map((hit) => hit.allergen));
  const onlyTagged = own
    .filter((c) => c.finding === "declared" && !inText.has(shop.keys[c.bit]!))
    .map((c) => shop.labels[c.bit]!.toLowerCase());

  return (
    <>
      <label className="search">
        What would you usually buy?
        <input
          type="search"
          value={query}
          placeholder="Try pesto, muesli bars or tomato soup"
          onChange={(e) => {
            setQuery(e.target.value);
            setPicked(undefined);
          }}
        />
      </label>
      {matches.length > 0 && (
        <ul className="matches">
          {matches.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => {
                  setPicked(entry);
                  setQuery(entry.name);
                }}
              >
                {entry.name} <small>{entry.brand}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query && !picked && !matches.length && (
        <p className="quiet">Nothing here has that name. Try fewer words.</p>
      )}

      {picked && detail && choice && (
        <>
          <section className="picked">
            <h1>{picked.name}</h1>
            <p>
              {picked.brand}
              {own.length > 0 ? (
                <strong className="bad"> {describe(own)}</strong>
              ) : (
                <span> {avoid.length ? "Nothing you avoid was found." : ""}</span>
              )}
            </p>
            <Evidence shop={shop} text={detail.text} avoid={avoid} />
            {onlyTagged.length > 0 && (
              <p className="quiet">
                This text does not mention {onlyTagged.join(" or ")}. The database entry lists it,
                so it counts.
              </p>
            )}
          </section>

          <h2>Swaps where nothing you avoid was found</h2>
          {choice.offered.length === 0 && (
            <p className="quiet">
              None of the similar products pass. That is an answer too: this list will not stretch
              to fill the space.
            </p>
          )}
          <ul className="tickets">
            {choice.offered.map((entry) => (
              <li key={entry.id}>
                <button type="button" onClick={() => (setPicked(entry), setQuery(entry.name))}>
                  <b>{entry.name}</b>
                  <span>{entry.brand}</span>
                  <em>Check the label</em>
                </button>
              </li>
            ))}
          </ul>

          {choice.leftOut.length > 0 && (
            <details className="left-out" open>
              <summary>
                {choice.leftOut.length} closer {choice.leftOut.length === 1 ? "match" : "matches"}{" "}
                left out, and why
              </summary>
              <ul>
                {choice.leftOut.slice(0, 12).map(({ entry, conflicts: found }) => (
                  <li key={entry.id} data-finding={found[0]!.finding}>
                    <b>{entry.name}</b> <small>{entry.brand}</small>
                    <span>{describe(found)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </>
  );
}
