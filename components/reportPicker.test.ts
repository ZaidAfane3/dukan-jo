import { describe, expect, it } from "vitest";
import { columnsOf, defaultColumns, legacyColumns, pickedColumns, TYPE_ORDER } from "./reportColumns";
import { COLUMN_HELP, GROUP_NAMES, columnHelp } from "./reportColumnsContent";
import { COLUMN_GROUPS, FIXED_COLUMNS, groupOf, GROUP_ORDER, groupOn, groupsOf, inTypeOrder, quickColumns, withColumn, withGroup } from "./reportPicker";

/* The report file's column picker (owner, 20 Dec 2026: IDEA 2, trimmed): no ready-made cards (a new report starts on Quick
   look's columns), sections with plain on/off switches, and a «؟» on every column */

const ids = (s: number) => columnsOf(s).map((c) => c.id);

describe("Quick look: the columns a new report starts with", () => {
  it("Quick look gives each type its short set, in the type's own order, and a new report starts on it", () => {
    expect(quickColumns(0)).toEqual(["day", "sold", "net", "charged", "profit"]);
    expect(quickColumns(1)).toEqual(["day", "placed", "sold", "cancelled", "average"]);
    expect(quickColumns(7)).toEqual(["number", "placedAt", "status", "customer", "total"]);
    expect(quickColumns(2)).toEqual(["customer", "orders", "spent", "last"]);
    expect(quickColumns(5)).toEqual(["method", "orders", "received", "toCollect"]);
    expect(quickColumns(6)).toEqual(["product", "inStock", "status", "units"]);
    expect(quickColumns(4)).toEqual(["customer", "total", "left", "status"]);
    expect(quickColumns(3)).toEqual(["day", "visits", "orders", "conversion"]);
    expect(quickColumns(8)).toEqual(["number", "deliveredAt", "commission", "state", "left"]);
    for (const s of TYPE_ORDER) {
      const q = quickColumns(s);
      expect(q).toEqual(defaultColumns(s));
      expect(q).toEqual(inTypeOrder(s, q));
      /* short: never every column */
      expect(q.length).toBeGreaterThan(0);
      expect(q.length).toBeLessThan(ids(s).length);
    }
  });

  it("old saved reports open with their own columns, cleaned, never changed to Quick look", () => {
    /* a report saved before the picker keeps the columns its file had */
    for (const s of [0, 1, 2, 3, 4, 5, 6]) {
      const kept = inTypeOrder(s, pickedColumns(s, undefined));
      expect(kept).toEqual(legacyColumns(s));
      expect(kept).not.toEqual(quickColumns(s));
    }
    /* the starting set before 20 Dec (more columns): as saved */
    const before = ["day", "sold", "gross", "discounts", "net", "delivery", "charged", "commission"];
    expect(inTypeOrder(0, pickedColumns(0, before))).toEqual(before);
    /* saved in another order, with an unknown id, or without the day: cleaned, the day back first */
    expect(inTypeOrder(0, pickedColumns(0, ["vat", "gone", "net"]))).toEqual(["day", "net", "vat"]);
  });
});

describe("the sections", () => {
  it("every column of every type is in exactly one section (a day file's day in none), and every section has a name", () => {
    for (const s of TYPE_ORDER) {
      const fixed = FIXED_COLUMNS[s] ?? [];
      const placed = ids(s).filter((id) => !fixed.includes(id));
      const map = COLUMN_GROUPS[s];
      expect(Object.keys(map).sort()).toEqual([...placed].sort());
      const groups = groupsOf(s);
      expect(groups.flatMap((g) => g.ids).sort()).toEqual([...placed].sort());
      /* in the shown order, none empty, each section's columns in the type's order */
      expect(groups.map((g) => g.key)).toEqual(GROUP_ORDER.filter((k) => groups.some((g) => g.key === k)));
      for (const g of groups) {
        expect(g.ids.length).toBeGreaterThan(0);
        expect(g.ids).toEqual(ids(s).filter((id) => g.ids.includes(id)));
        expect(GROUP_NAMES[g.key][0] && GROUP_NAMES[g.key][1]).toBeTruthy();
      }
    }
  });

  it("no Dates section (owner, 20 Dec 2026): each date sits with what it dates", () => {
    expect(GROUP_ORDER as readonly string[]).not.toContain("dates");
    expect(Object.keys(GROUP_NAMES)).not.toContain("dates");
    expect([groupOf(7, "placedAt"), groupOf(7, "deliveredAt"), groupOf(7, "cancelledAt"), groupOf(7, "refundedAt"), groupOf(7, "paidAt")]).toEqual(["orders", "orders", "orders", "orders", "pay"]);
    expect([groupOf(2, "first"), groupOf(2, "last")]).toEqual(["orders", "orders"]);
    expect([groupOf(4, "left"), groupOf(4, "lastReminder"), groupOf(4, "orderAt")]).toEqual(["details", "orders", "orders"]);
    expect([groupOf(8, "placedAt"), groupOf(8, "deliveredAt"), groupOf(8, "dueAt")]).toEqual(["details", "details", "pay"]);
  });

  it("no Bastah commission section (owner, 20 Dec 2026): the commission is a cost; the statement's amounts together", () => {
    expect(GROUP_ORDER as readonly string[]).not.toContain("fee");
    expect(Object.keys(GROUP_NAMES)).not.toContain("fee");
    expect([groupOf(0, "commission"), groupOf(0, "commissionAnswers"), groupOf(7, "rate"), groupOf(7, "commission")]).toEqual(["costs", "costs", "costs", "costs"]);
    expect([groupOf(8, "base"), groupOf(8, "rate"), groupOf(8, "commission")]).toEqual(["money", "money", "money"]);
  });

  it("a day file's Day is always in the file, first, and can't be switched off", () => {
    expect(FIXED_COLUMNS).toEqual({ 0: ["day"], 1: ["day"], 3: ["day"] });
    for (const s of [0, 1, 3]) {
      expect(quickColumns(s)[0]).toBe("day");
      expect(groupsOf(s).some((g) => g.ids.includes("day"))).toBe(false);
      expect(inTypeOrder(s, ["orders"])[0]).toBe("day");
      expect(withColumn(s, ids(s), "day", false)).toEqual(ids(s));
    }
    /* an older report saved without it gets it back */
    expect(inTypeOrder(0, ["net"])).toEqual(["day", "net"]);
  });

  it("a section's switch is plain on/off: on only when every column in it is", () => {
    expect(groupOn(0, ids(0), "money")).toBe(true);
    expect(groupOn(0, ["day"], "money")).toBe(false);
    /* some in: off (its count line says how many); switched on, all of them go in */
    expect(groupOn(0, ["day", "net"], "money")).toBe(false);
    expect(groupOn(0, withGroup(0, ["day", "net"], "money", true) ?? [], "money")).toBe(true);
  });

  it("switching a column or a section keeps the type's order, and never leaves the file empty", () => {
    expect(withColumn(0, ["net", "day"], "sold", true)).toEqual(["day", "sold", "net"]);
    expect(withColumn(0, ["day", "net"], "net", false)).toBeNull();
    expect(withColumn(2, ["spent"], "spent", false)).toBeNull();
    expect(withGroup(0, ["day"], "pay", true)).toEqual(["day", "cash", "cliq", "card", "payNone"]);
    expect(withGroup(0, ["day", "cash", "card", "profit"], "pay", false)).toEqual(["day", "profit"]);
    expect(withGroup(3, ["visits", "views", "orders"], "visits", false)).toEqual(["day", "orders"]);
    /* only the days left: refused (owner, 20 Dec 2026: the day is not one he picks) */
    expect(withGroup(3, ["visits", "views"], "visits", false)).toBeNull();
    expect(withGroup(6, ["product", "brand"], "details", false)).toBeNull();
    /* a section with some in, switched on, fills in the rest */
    expect(withGroup(0, ["net"], "money", true)).toEqual(["day", "gross", "discounts", "net", "delivery", "charged"]);
  });
});

describe("the «؟» beside every column", () => {
  it("every column of every type has an Arabic and an English line, short and plain", () => {
    for (const s of TYPE_ORDER) {
      for (const id of ids(s)) {
        const [ar, en] = COLUMN_HELP[s]?.[id] ?? ["", ""];
        expect(ar, `${s}:${id} ar`).toMatch(/\S/);
        expect(en, `${s}:${id} en`).toMatch(/\S/);
        expect(ar).toMatch(/[؀-ۿ]/);
        /* one or two sentences */
        expect(en.split(/[.!?…](\s|$)/).filter((x) => x && x.trim()).length).toBeLessThanOrEqual(2);
        expect(columnHelp(s, id, "ar")).toBe(ar);
        expect(columnHelp(s, id, "en")).toBe(en);
      }
      /* none for a column the type doesn't have */
      expect(Object.keys(COLUMN_HELP[s]).sort()).toEqual([...ids(s)].sort());
    }
  });
});
