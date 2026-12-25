import { useEffect, useRef, useState } from "react";
import type { Shop } from "./data";
import { Evidence } from "./Evidence";
import { type Conflict, choose, conflicts, type Detail, type Entry, findingFor, search } from "./lib/swaps";

const WHY: Record<Conflict["finding"], string> = {
  declared: "contains",
  suspected: "probably contains",
  traces: "may contain",
  "not found": "",
};

// Something to look at before the visitor types.
const EXAMPLE = "Creamy Pesto Mayonnaise";
const SHOWN = 12;

interface Props {
  shop: Shop;
  avoid: number[];
  acceptTraces: boolean;
}

export function Swap({ shop, avoid, acceptTraces }: Props) {
  const [picked, setPicked] = useState(() => shop.entries.find((e) => e.name === EXAMPLE));
  const [query, setQuery] = useState(picked?.name ?? "");
  const [detail, setDetail] = useState<Detail>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const chosen = useRef(false);

  useEffect(() => {
    setDetail(undefined);
    setFailed(false);
    if (!picked) return;
    let current = true;
    shop.detail(picked.id).then(
      (d) => current && setDetail(d),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [shop, picked, attempt]);

  // The button that was pressed is gone, so move the focus to what it opened.
  useEffect(() => {
    if (detail && chosen.current) heading.current?.focus();
    chosen.current = false;
  }, [detail]);

  const pick = (entry: Entry) => {
    chosen.current = true;
    setPicked(entry);
    setQuery(entry.name);
  };

  const describe = (found: Conflict[]) =>
    found.map((c) => `${WHY[c.finding]} ${shop.labels[c.bit]!.toLowerCase()}`).join(", ");

  const matches = picked ? [] : search(shop.entries, query);
  const choice =
    detail && choose(detail.similar.map((id) => shop.entries[id]!), avoid, acceptTraces);
  const own = picked ? conflicts(picked, avoid, acceptTraces) : [];
  const accepted = (entry: Entry) =>
    acceptTraces
      ? avoid.filter((bit) => findingFor(entry, bit) === "traces").map((bit) => ({
          bit,
          finding: "traces" as const,
        }))
      : [];
  const ownTraces = picked ? accepted(picked) : [];
  const someTraces = choice?.offered.some((entry) => accepted(entry).length > 0);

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
                onClick={() => pick(entry)}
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

      <p role="status" className="only-heard">
        {matches.length > 0 && `${matches.length} products match.`}
        {choice && `${choice.offered.length} swaps, ${choice.leftOut.length} left out.`}
      </p>
      {failed && (
        <p role="alert">
          This product did not load.{" "}
          <button type="button" className="plain" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </p>
      )}

      {picked && detail && choice && (
        <>
          <section className="picked">
            <h1 ref={heading} tabIndex={-1}>
              {picked.name}
            </h1>
            <p>
              {picked.brand}
              {own.length > 0 ? (
                <strong className="bad"> {describe(own)}</strong>
              ) : (
                <span> {ownTraces.length
                    ? `${describe(ownTraces)}, which you accept`
                    : avoid.length > 0 && "Nothing you avoid was found."}</span>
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

          <h2>
            {someTraces
              ? "Swaps with nothing worse than a “may contain”"
              : "Swaps where nothing you avoid was found"}
          </h2>
          {choice.offered.length === 0 && (
            <p className="quiet">
              None of the similar products pass. That is an answer too: this list will not stretch
              to fill the space.
            </p>
          )}
          <ul className="tickets">
            {choice.offered.map((entry) => (
              <li key={entry.id}>
                <button type="button" onClick={() => pick(entry)}>
                  <b>{entry.name}</b>
                  <span>{entry.brand}</span>
                  {accepted(entry).length > 0 && <small>{describe(accepted(entry))}</small>}
                  <em>Check the label</em>
                </button>
              </li>
            ))}
          </ul>

          {choice.leftOut.length > 0 && (
            <details className="left-out" open>
              <summary>
                {choice.leftOut.length} similar{" "}
                {choice.leftOut.length === 1 ? "product" : "products"} left out, and why
                {choice.leftOut.length > SHOWN && ` (the closest ${SHOWN})`}
              </summary>
              <ul>
                {choice.leftOut.slice(0, SHOWN).map(({ entry, conflicts: found }) => (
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
