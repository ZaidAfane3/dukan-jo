import { describe, expect, it } from "vitest";
import { applyFilters, countOf, filtersFrom, NO_FILTERS, writeFilters, type FilterItem } from "./themeFilters";

type T = FilterItem & { id: string };
const items: T[] = [
  { id: "misk", price: 19.99, releasedAt: 100 },
  { id: "lamma", price: 39, releasedAt: 300 },
  { id: "gift", price: 0, releasedAt: 200 },
];
const ids = (xs: T[]) => xs.map((x) => x.id);

describe("theme store filter", () => {
  it("reads the address, keeping only known values", () => {
    expect(filtersFrom(new URLSearchParams("price=paid,free,bogus&sort=newest&theme=lamma"))).toEqual({ price: ["free", "paid"], sort: "newest" });
    expect(filtersFrom(new URLSearchParams("price=cheap&sort=cheap"))).toEqual(NO_FILTERS);
  });

  it("writes the address and leaves its other parts (?theme=) alone", () => {
    const p = writeFilters(new URLSearchParams("theme=lamma&price=free"), { price: ["paid"], sort: "price-asc" });
    expect(p.get("theme")).toBe("lamma");
    expect(p.get("price")).toBe("paid");
    expect(p.get("sort")).toBe("price-asc");
    expect(writeFilters(new URLSearchParams("price=free&sort=newest"), NO_FILTERS).toString()).toBe("");
  });

  it("filters by price; Free and Paid together show both", () => {
    expect(ids(applyFilters(items, { ...NO_FILTERS, price: ["free"] }))).toEqual(["gift"]);
    expect(ids(applyFilters(items, { ...NO_FILTERS, price: ["paid"] }))).toEqual(["misk", "lamma"]);
    expect(ids(applyFilters(items, { ...NO_FILTERS, price: ["free", "paid"] }))).toEqual(["misk", "lamma", "gift"]);
    expect(applyFilters(items.slice(0, 2), { ...NO_FILTERS, price: ["free"] })).toEqual([]);
  });

  it("sorts, keeping the store's order among equals", () => {
    expect(ids(applyFilters(items, NO_FILTERS))).toEqual(["misk", "lamma", "gift"]);
    expect(ids(applyFilters(items, { ...NO_FILTERS, sort: "newest" }))).toEqual(["lamma", "gift", "misk"]);
    expect(ids(applyFilters(items, { ...NO_FILTERS, sort: "price-asc" }))).toEqual(["gift", "misk", "lamma"]);
    expect(ids(applyFilters(items, { ...NO_FILTERS, sort: "price-desc" }))).toEqual(["lamma", "misk", "gift"]);
  });

  it("counts free and paid themes", () => {
    expect(countOf(items, "free")).toBe(1);
    expect(countOf(items, "paid")).toBe(2);
  });
});
