/* Pieces that could not go back to stock, the archive lists that did not load, "Payment received" in the archive, and an
   old list answer that comes after a change made here (review round 5). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Row } from "./OrderBoard";
import { PayReceived } from "./OrderPaid";
import { itemsText } from "./orderStock";
import { sumLines } from "./stockLines";
import { boardCopy, ordersCopy } from "./ordersContent";

const src = (f: string) => readFileSync(path.join(__dirname, f), "utf8").replace(/\r\n/g, "\n");
const red = { ar: "أحمر", en: "Red" };

describe("pieces that could not go back to stock", () => {
  it("are said once for every order moved together", () => {
    const lines = sumLines([
      { name: "Shirt", qty: 1, size: "M", colour: red },
      { name: "Shirt", qty: 2, size: "M", colour: { ...red } },
      { name: "Shirt", qty: 1, size: "S", colour: red },
    ]);
    expect(itemsText(lines, "en")).toBe("Shirt (Size: M, Colour: Red) ×3, Shirt (Size: S, Colour: Red) ×1");
    expect(itemsText(lines, "ar")).toBe("Shirt (المقاس: M، اللون: أحمر) ×3، Shirt (المقاس: S، اللون: أحمر) ×1");
  });
  it("the words name no status: the order may be refunded, or back to New", () => {
    expect(ordersCopy.en.notBack).not.toMatch(/cancel/i);
    expect(ordersCopy.ar.notBack).not.toMatch(/أُلغي|ملغى/);
  });
  it("every move says them too, and a deletion", () => {
    const s = src("Orders.tsx");
    expect(s.match(/= await setOrderStatus\([^)]*, stuck\)/g)).toHaveLength(3);
    expect(s.match(/sayNotBack\((stuck|stockLines\(r\.data\.notBack)/g)).toHaveLength(4);
  });
});

describe("the archive", () => {
  it("is named without a place: it is under the board, and a chip over the table", () => {
    for (const l of ["en", "ar"] as const) for (const w of [boardCopy[l].archivedOneHint, boardCopy[l].archivedManyHint]) expect(w).not.toMatch(/at the top|أعلى/);
  });
  it("a delivered CliQ order not paid yet has the button its line names; a paid or cash one has none", () => {
    const row = { id: 7, serverId: "7", customer: "Lina", phone: "", total: 5, status: "delivered", channel: 1, pay: "cliq", payment: "test", created: 0 } as unknown as Row;
    const html = (x: Partial<Row>, lang: "en" | "ar" = "en") => renderToStaticMarkup(createElement(PayReceived, { row: { ...row, ...x }, lang, onPay: async () => {} }));
    expect(html({})).toContain(ordersCopy.en.payReceived);
    expect(html({}, "ar")).toContain(ordersCopy.ar.payReceived);
    expect(html({ payment: "paid" })).toBe("");
    expect(html({ pay: "cash" })).toBe("");
    for (const f of ["Orders.tsx", "OrdersArchive.tsx"]) expect(src(f), f).toMatch(/payAction=\{<PayReceived /);
  });
  it("a list that did not load is neither empty nor on its way", () => {
    const s = src("Orders.tsx");
    expect(s).toMatch(/if \(!j \|\| !Array\.isArray\(j\.orders\)\) return setArchFailed\(archKey\)/);
    expect(s).toMatch(/!archLoading && !archBad && .*<EmptyState compact/);
  });
});

it("a list read before a change made here leaves every total of the board alone", () => {
  const s = src("Orders.tsx");
  for (const set of ["setServerTotal(j.total)", "setServerArchived(got.archived)", "setServerCounts(Object"]) {
    const line = s.split("\n").find((l) => l.includes(set));
    expect(line, set).toContain("!changes.anySince(began)");
  }
});
