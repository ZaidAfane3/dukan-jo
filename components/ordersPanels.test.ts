/* The orders pages' panels, filter and archive search: small rules that were broken once. */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { placeKey, type Row } from "./OrderBoard";
import { archiveHits } from "./orderArchive";

const src = (f: string) => readFileSync(path.join(__dirname, f), "utf8");
const row = (x: Partial<Row>) => ({ id: 1, customer: "Lina", phone: "", total: 1, status: "pending", channel: 0, created: 0, ...x }) as Row;

describe("the city filter", () => {
  it("keeps a city by one value, whichever language the order was saved in", () => {
    expect(placeKey(row({ city: "الزرقاء" }))).toBe("Zarqa");
    expect(placeKey(row({ city: "Zarqa" }))).toBe("Zarqa");
    expect(placeKey(row({ city: "Petra" }))).toBe("Petra");
  });
  it("an order to pick up has no city", () => {
    expect(placeKey(row({ city: "Zarqa", fulfil: "pickup" }))).toBe("");
    expect(placeKey(row({}))).toBe("");
  });
});

describe("the archive's search", () => {
  it("joins the loaded matches and the server's, each order once, newest first; his own orders stay", () => {
    const own = { id: 9, created: 5 };
    const a = { id: 1, serverId: "a", created: 1 };
    const b = { id: 2, serverId: "b", created: 9 };
    expect(archiveHits([own, a], [a, b])).toEqual([b, own, a]);
    expect(archiveHits([own], [])).toEqual([own]);
  });
});

describe("panels and the boxes over them", () => {
  it("the manual order's × and Cancel ask first, as Escape does", () => {
    const s = src("OrderBoard.tsx");
    const panel = s.slice(s.indexOf("export function ManualOrderPanel"));
    expect(panel).toContain("onClick={close}");
    expect(panel).not.toContain("onClick={onClose}");
  });
  it("the delete box counts as open over the order's panel, so Escape closes only the box", () => {
    expect(src("Orders.tsx")).toMatch(/confirmDelete && current && \(\s*<div className="ob-over /);
  });
  it("every side panel and pop-up leaves an Escape that something inside it used", () => {
    for (const f of ["OrderBoard.tsx", "DashModal.tsx", "ReportsPanels.tsx", "Products.tsx", path.join("dash", "Drawer.tsx")]) expect(src(f), f).toContain("e.defaultPrevented");
  });
  it("every form guarded by useLeaveGuard closes through it", () => {
    const bad: string[] = [];
    for (const f of readdirSync(__dirname).filter((x) => x.endsWith(".tsx") && !x.includes(".test."))) {
      const s = src(f);
      /* each function that wraps onClose in the guard has no button that skips it */
      for (const part of s.split(/\n(?=(?:export )?function )/)) if (/leave\(onClose\)/.test(part) && /onClick=\{onClose\}/.test(part)) bad.push(f);
    }
    expect(bad).toEqual([]);
  });
});

describe("a refused move", () => {
  it("every caller of setOrderStatus reads whether the order was moved", () => {
    const calls = src("Orders.tsx").split("\n").filter((l) => /setOrderStatus\(/.test(l));
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter((l) => !/=\s*(await )?setOrderStatus\(/.test(l))).toEqual([]);
  });
});
