/* The report file's column picker (owner, 20 Dec 2026: IDEA 2 «مجموعات جاهزة وأقسام» / "Ready-made sets + groups" of
   Downloads/Dukkan-QA/column-picker-ideas.html), as the owner trimmed it the same day: no ready-made cards; a new report
   starts with the type's «نظرة سريعة» / Quick look columns (reportColumns.ts `on`) switched on, and he adjusts them in
   the type's folding sections, each column with a switch, and a plain on/off switch per section (on only when every
   column in it is). The rules only, no React (the form is components/ReportsPanels.tsx CreateForm,
   its words reportsContent.ts and reportColumnsContent.ts).

   A report keeps its columns as before (SavedReport.columns: string[], in the type's own order); an older one simply
   opens with its own columns on. The file always has at least one column he picked (a day file's day does not count):
   a change that would leave none is refused (null). A day file's
   «اليوم» / Day column (Sales, Orders, Visitors: what its rows are) is always in, first, and in no section (owner, 20 Dec
   2026: no «التواريخ» / Dates section; the other dates sit with what they date). */

import { columnsOf, defaultColumns, isProfitColumn } from "./reportColumns";

/** The sections, in the order they are shown (a type shows only the ones it has columns in) */
export const GROUP_ORDER = ["money", "orders", "pay", "costs", "tax", "stock", "visits", "details"] as const;
export type GroupKey = (typeof GROUP_ORDER)[number];

/** The columns always in a type's file, in no section: a day file's day (what its rows are) */
export const FIXED_COLUMNS: Record<number, readonly string[]> = { 0: ["day"], 1: ["day"], 3: ["day"] };
const fixedOf = (section: number): readonly string[] => FIXED_COLUMNS[section] ?? [];

/** Each type's columns by section (by the saved section number, reportColumns.ts FILES), as the mock-up groups them */
export const COLUMN_GROUPS: Record<number, Record<string, GroupKey>> = {
  /* Sales */
  0: {
    sold: "orders", onWayCount: "orders", onWayAmount: "orders", handTotalOnly: "orders",
    gross: "money", discounts: "money", net: "money", delivery: "money", charged: "money",
    cash: "pay", cliq: "pay", card: "pay", payNone: "pay",
    cogs: "costs", cogsBack: "costs", cogsUnknown: "costs", freeDelivery: "costs", costs: "costs", profit: "costs", unknownCost: "costs",
    vatDue: "tax", refundsCount: "tax", refundsAmount: "tax", refundsNet: "tax", afterRefunds: "tax", vat: "tax", vatRefunds: "tax",
  },
  /* Orders */
  1: {
    placed: "orders", sold: "orders", delivered: "orders", cancelled: "orders", refunded: "orders", open: "orders", units: "orders",
    store: "details", hand: "details", dukkan: "details", own: "details", pickup: "details",
    average: "money",
  },
  /* Order lines */
  7: {
    number: "details", channel: "details", customer: "details", city: "details", products: "details", way: "details",
    placedAt: "orders", deliveredAt: "orders", status: "orders", cancelledAt: "orders", refundedAt: "orders",
    gross: "money", discount: "money", discountCode: "money", delivery: "money", total: "money",
    pay: "pay", paid: "pay", paidAt: "pay",
    cogs: "costs", freeDelivery: "costs",
    vat: "tax",
  },
  /* Customers */
  2: { customer: "details", city: "details", orders: "orders", lost: "orders", spent: "money", average: "money", first: "orders", last: "orders" },
  /* Payments */
  5: { method: "pay", received: "pay", toCollect: "pay", orders: "orders", test: "orders", total: "money", refunded: "tax" },
  /* Inventory */
  6: {
    product: "details", category: "details", brand: "details", shown: "details", sku: "details",
    price: "money", sale: "money",
    cost: "costs", value: "costs",
    inStock: "stock", options: "stock", status: "stock", stockAtEnd: "stock",
    units: "orders",
  },
  /* Abandoned carts */
  4: { customer: "details", products: "details", left: "details", total: "money", status: "orders", reminders: "orders", lastReminder: "orders", order: "orders", orderAt: "orders" },
  /* Visitors */
  3: { visitors: "visits", visits: "visits", views: "visits", conversion: "visits", orders: "orders" },
};

/** The section a column is in (a column added later and not yet placed: Details) */
export const groupOf = (section: number, id: string): GroupKey => COLUMN_GROUPS[section]?.[id] ?? "details";

/** The ids a type offers now, in its own order */
const offeredIds = (section: number): string[] => columnsOf(section).map((c) => c.id);

/** `ids` cleaned: the ones the type offers, once each, in the type's own order (the order the file and the saved report
    keep), with the type's fixed columns (a day file's day) always in. A column his plan hides stays: it is his choice. */
export function inTypeOrder(section: number, ids: readonly string[]): string[] {
  const want = new Set([...fixedOf(section), ...ids]);
  return offeredIds(section).filter((id) => want.has(id));
}

/** «نظرة سريعة» / Quick look: the type's short set, switched on when a new report opens */
export const quickColumns = (section: number, noProfit = false): string[] => defaultColumns(section).filter((id) => !(noProfit && isProfitColumn(section, id)));

/** The columns of `ids` his file really has: with `noProfit` (his plan has no costs and profit) without those columns; a
    report that asked for nothing else gets the type's Quick look ones, never an empty file. What he saved is not changed. */
export function shownColumns(section: number, ids: readonly string[], noProfit = false): string[] {
  if (!noProfit) return [...ids];
  const shown = ids.filter((id) => !isProfitColumn(section, id));
  return pickedOnly(section, shown).length ? shown : quickColumns(section, true);
}
/** The ones of `ids` his plan hides: saved again with an edit, so they are back when his plan has them */
export const hiddenColumns = (section: number, ids: readonly string[], noProfit = false): string[] => (noProfit ? ids.filter((id) => isProfitColumn(section, id)) : []);

/** The type's sections that have columns, in GROUP_ORDER, each with its columns in the type's order (a fixed column is
    in none); `noProfit`: without the costs and the profit */
export function groupsOf(section: number, noProfit = false): { key: GroupKey; ids: string[] }[] {
  const fixed = fixedOf(section);
  const ids = columnsOf(section, noProfit).map((c) => c.id).filter((id) => !fixed.includes(id));
  return GROUP_ORDER.map((key) => ({ key, ids: ids.filter((id) => groupOf(section, id) === key) })).filter((g) => g.ids.length > 0);
}

/** A section's switch: on only when every one of its columns is in the file (some in: off, its count line says how
    many); switched on it puts them all in, switched off it takes them all out */
export function groupOn(section: number, columns: readonly string[], key: GroupKey, noProfit = false): boolean {
  const ids = groupsOf(section, noProfit).find((g) => g.key === key)?.ids ?? [];
  const have = new Set(columns);
  return ids.length > 0 && ids.every((id) => have.has(id));
}

/** The columns he picked: all but the type's fixed ones (a day file's day, which the bar does not show, owner 20 Dec 2026) */
export const pickedOnly = (section: number, columns: readonly string[]): string[] => columns.filter((id) => !fixedOf(section).includes(id));

/** `next` when it keeps at least one column he picked (a file of only its days says nothing), else null */
const keepsOne = (section: number, next: string[]): string[] | null => (pickedOnly(section, next).length ? next : null);

/** The columns with one column switched on or off, in the type's order; null when that would leave none he picked */
export function withColumn(section: number, columns: readonly string[], id: string, on: boolean): string[] | null {
  return keepsOne(section, inTypeOrder(section, on ? [...columns, id] : columns.filter((x) => x !== id)));
}

/** The columns with a whole section switched on or off, in the type's order; null when that would leave none he picked */
export function withGroup(section: number, columns: readonly string[], key: GroupKey, on: boolean, noProfit = false): string[] | null {
  const ids = groupsOf(section, noProfit).find((g) => g.key === key)?.ids ?? [];
  const drop = new Set(ids);
  return keepsOne(section, inTypeOrder(section, on ? [...columns, ...ids] : columns.filter((x) => !drop.has(x))));
}
