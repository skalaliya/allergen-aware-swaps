// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";

beforeEach(() => {
  location.hash = "";
  // The files that the real page loads, read from disk.
  vi.stubGlobal("fetch", async (path: string) => {
    const file = path.slice(path.indexOf("data/"));
    return new Response(await readFile(`public/${file}`, "utf8"));
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("says when only the database names the allergen", async () => {
  render(<App />);
  const name = "Premium Muesli Bars Triple Berry";
  fireEvent.change(await screen.findByRole("searchbox"), { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
  expect(await screen.findByText(/This text does not mention milk/)).toBeTruthy();
});

it("changes the swaps after the shopper adds an allergen", async () => {
  render(<App />);
  await screen.findByText("Swaps where nothing you avoid was found");
  const before = screen.getAllByText("Check the label").map((e) => e.parentElement!.textContent);
  fireEvent.click(screen.getByLabelText("Egg"));
  await waitFor(() => {
    const after = screen.queryAllByText("Check the label").map((e) => e.parentElement!.textContent);
    expect(after).not.toEqual(before);
  });
});

it("suspects a misspelled hazelnut that the word list cannot see", async () => {
  location.hash = "#label";
  render(<App />);
  fireEvent.click(await screen.findByLabelText("Tree nuts"));
  const row = within(screen.getByRole("table")).getByRole("row", { name: /Tree nuts/ });
  expect(row.textContent).toContain("the model suspects it");
});

it("still reports a trace that the shopper accepts", async () => {
  location.hash = "#label";
  render(<App />);
  const box = await screen.findByRole("textbox");
  fireEvent.change(box, { target: { value: "Sugar, cocoa, salt. May contain milk." } });
  fireEvent.click(screen.getByLabelText(/May contain/));
  expect(screen.getByText("May contain (you accept this)")).toBeTruthy();
});

it("says so when a label cannot be read", async () => {
  location.hash = "#label";
  render(<App />);
  const box = await screen.findByRole("textbox");
  fireEvent.change(box, { target: { value: "Cacahuètes grillées, sucre, huile végétale, sel" } });
  expect(screen.getByText(/cannot be judged/)).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
});
