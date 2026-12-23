/* A box's red error goes once the box is put right, not at the next Save; and an empty board column whose orders are not
   loaded yet says so (review round 5). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { undoShortText } from "./orderStock";
import { archiveNote, boardCopy, ordersCopy } from "./ordersContent";
import { offerUndo, runUndo, useUndo } from "./undo";

/* the undo's state read as a page reads it, with no page */
vi.mock("react", async (real) => ({ ...(await real<typeof import("react")>()), useSyncExternalStore: (_: unknown, now: () => unknown) => now() }));

const src = (f: string) => readFileSync(path.join(__dirname, f), "utf8").replace(/\r\n/g, "\n");

describe("an error said on Save", () => {
  it("in the manual order: each box told of shows what is wrong with it now", () => {
    const s = src("OrderBoard.tsx");
    const panel = s.slice(s.indexOf("export function ManualOrderPanel"));
    expect(panel).toContain("told.map((k) => [k, now[k]])");
    expect(panel).not.toContain("setErr(");
  });
  it.each([
    ["CustomerMail.tsx", ["setSubject(e.target.value)", "setMessage(e.target.value)", "setReply(e.target.value)"], /setProblem\(""\)/],
    ["OrderReturns.tsx", ["setAmount(typedMoney(e.target.value))", "setWhy(e.target.value)"], /setError\(""\)/],
    ["Reminders.tsx", ["setName(e.target.value)", "setAmount(typedCount(", "setDiscount(typedCount("], /fixed\("(name|amount|discount)"\)/],
    ["Support.tsx", ["setSubject(e.target.value)", "setMessage(e.target.value)"], /setErrors\(/],
    ["storefront/ReturnRequest.tsx", ["setNumber(digits(e.target.value))", "{ setReason(r)"], /setError\(""\)/],
    ["storefront/ShopperAccount.tsx", ["setPhone(typedPhone(e.target.value))", "setCode(codeDigits(e.target.value))"], /setError\(""\)/],
    ["diwan/PaymentEdit.tsx", ["setReason(e.target.value)", "setMyPassword(x)"], /setErr\(""\)/],
    ["diwan/StaffEmail.tsx", ["setEmail(e.target.value)", "setMyPassword(x)", "setCode(codeDigits(e.target.value))"], /setErr\(""\)/],
  ] as [string, string[], RegExp][])("%s: typing clears it", (f, boxes, clears) => {
    const lines = src(f).split("\n");
    for (const box of boxes) expect(lines.find((l) => l.includes(box)), box).toMatch(clears);
  });
});

describe("an empty board column", () => {
  it("with orders not loaded yet says so and loads its own, with or without a filter", () => {
    const s = src("Orders.tsx");
    expect(s).toMatch(/\) : hasOlder\(k\) \? \(/);
    expect(s).toContain("{ofN ? o.stageNoMatch : o.stageOlder}");
    expect(s).toContain("onClick={() => loadMore(k)}");
    expect(s).toContain('if (stage) sp.set("status", stage);');
  });
  it("in both languages, without dashes", () => {
    for (const l of ["en", "ar"] as const) for (const w of [ordersCopy[l].stageOlder, ordersCopy[l].stageNoMatch]) expect(w).toMatch(/^[^\u2013\u2014]+\.$/);
  });
});

describe("orders that could not go to the archive", () => {
  it("one moved off Delivered elsewhere is said by number with that reason, never as a bad connection", () => {
    const one = archiveNote("en", { total: 3, left: 0, stayed: [1699] });
    expect(one.title).toBe("2 of 3 orders moved to the archive");
    expect(one.hint.replace(/[\u2066\u2069]/g, "")).toBe("Order #1699 is no longer Delivered, so it stayed on the board.");
    for (const l of ["en", "ar"] as const) {
      const none = archiveNote(l, { total: 7, left: 0, stayed: [1, 2, 3, 4, 5, 6, 7] });
      expect(none.title).toContain("#5");
      expect(none.title).not.toContain("#6");
      expect(none.title).not.toMatch(/connection|اتصال|\u2013|\u2014/);
    }
  });
  it("the ones with no answer are still to try again, beside it", () => {
    expect(archiveNote("en", { total: 600, left: 100, stayed: [] })).toEqual({ title: "500 of 600 orders moved to the archive", hint: boardCopy.en.archivedSomeHint });
    expect(archiveNote("en", { total: 2, left: 2, stayed: [] })).toEqual({ title: ordersCopy.en.statusFailed, hint: "" });
  });
});

describe("an Undo that can't take the stock again", () => {
  it("says the size is gone, or that the stock is short, and is not undone", async () => {
    const gone = [{ name: "Shirt", qty: 2, size: "M", gone: true as const }];
    expect(undoShortText(gone, "en")).toBe("Can't undo: this size or colour is no longer on the product: Shirt (Size: M) ×2.");
    expect(undoShortText([{ name: "Oud", qty: 1 }], "en")).toBe("Can't undo: not enough stock left for Oud ×1.");
    const id = offerUndo({ scope: "t", label: () => "Order deleted", undo: () => ({ why: (l) => undoShortText(gone, l) }) });
    expect(await runUndo(id)).toBe(false);
    expect(useUndo().note?.why?.("ar")).toBe(undoShortText(gone, "ar"));
  });
});

describe("the selection bar", () => {
  it("fits a phone, and no message covers it", () => {
    expect(src("orders.css")).toMatch(/@media \(max-width: 560px\) \{\n  \.ob-selbar, .*left: 12px; right: 12px; flex-wrap: wrap;/);
    expect(src("dash/Toast.tsx")).toMatch(/KEEP_CLEAR =\n.*\.ob-selbar\.on'/);
  });
});
