import { MAINTENANCE_KEY, maintenanceText } from "../maintenance";
import { INVOICE_KEY, type InvoiceSettings } from "../ordersContent";
import { ORDER_NUMBER_KEY } from "../orderNumbers";
import { PRODUCT_LAST_ID } from "../productIds";
import { cleanInvoice, cleanReminder, money, recordId, type Coupon, type Product, type Reminder } from "../records";
import { cleanQrPrefs, STORE_QR_KEY, type StoreQrPrefs } from "../storeQr";
import type { CategoryItem } from "../storefront/categories";
import { categoryList } from "./categories";
import { designRule, draftRule, pagesRule, themeFiltersRule, themesRule, type DesignValue, type DraftValue, type PagesValue, type ThemeFilters, type ThemesValue } from "./design";
import { discountList } from "./discounts";
import { draftList, type DraftItem } from "./igDraft";
import { ordersList, type OwnOrder } from "./ownOrders";
import { productList } from "./products";
import { reportList, type SavedReport } from "./reports";
import { setupKind, type SetupValue } from "./setup";

/* THE KINDS A STORE SAVES, the ones that go one change at a time (POST /api/store/change/<kind>/<id>): what each looks
   like, how it is read from the saved text and written back, and which of its fields a page may set. The server, the
   tour and the pages all go by these lists. A kind here is never in the browser's own copy of the store nor in a whole
   save (server/store/save.ts refuses its key): it has one way in. */

/** One value a store */
export type One = {
  /** his monthly sales goal in JOD (0: none) */
  goal: { amount: number };
  /** the look of the Store link page's QR code */
  qr: StoreQrPrefs;
  invoice: InvoiceSettings;
  /** the store closed to customers. `ready`: closed since the setup ended and never opened yet (maintenance.ts), which
      only the server sets */
  pause: { on: boolean; ready: boolean };
  setup: SetupValue;
  /** the design customers see (none: the store is not live), and what he keeps of one they don't */
  design: DesignValue;
  draft: DraftValue;
  /** his info pages */
  pages: PagesValue;
  themes: ThemesValue;
  /** the theme store's filters column folded away */
  themeFilters: ThemeFilters;
};
/** Lists of items, each with its id */
export type Lists = {
  /** the reminders of a cart left behind */
  reminders: Reminder;
  /** the reminders to buy again */
  repurchase: Reminder;
  discounts: Coupon;
  products: Product;
  categories: CategoryItem;
  /** the posts of the Instagram import he is about to add */
  igDraft: DraftItem;
  /** the orders he adds himself, and those from his store preview */
  orders: OwnOrder;
  /** the reports he made */
  reports: SavedReport;
};
export type OneKind = keyof One;
export type ListKind = keyof Lists;
export type Kinds = One & { [K in ListKind]: Lists[K][] };
export type Kind = keyof Kinds;
export type Fields<K extends OneKind = OneKind> = Partial<One[K]>;

export type KindRule<T> = {
  /** its name among the saved values */
  key: string;
  /** the saved value, each part checked (null, or broken: its defaults). Read twice it is the same. */
  read: (saved: unknown) => T;
  write: (value: T) => string;
  /** the fields a page may set; the rest are the server's. None: changed by its own ops only. */
  fields: readonly (keyof T & string)[];
  /** read when a page uses it; else with the other small ones */
  asked?: true;
};

/** An item as saved. `removed: <ms>` marks a deleted one, which can still come back. */
export type Row = Record<string, unknown>;
export type ItemSet = { was: object; set: object } & Record<string, unknown>;
export type ListRule<T extends { id: string | number }> = {
  key: string;
  /** one item checked (null: none). Done twice it gives the same. */
  clean: (row: Row) => T | null;
  /** what is checked across items, as the list is read */
  tidy?: (list: T[]) => T[];
  /** the fields a page may set, those that travel together in one group. None: changed by its own ops only. */
  groups: readonly (readonly (keyof T & string)[])[];
  /** what only the server sets on a new item */
  settle?: (item: T, now: number) => T;
  /** the number a new item gets (`rows`: the removed ones too); left out: its temporary id becomes its id */
  newId?: (rows: readonly Row[], now: number) => number;
  /** the newest that stay when one is added */
  most?: number;
  /** how long a removed one can come back: a day when left out */
  keepMs?: number;
  /** a list whose new item says more than its fields: the parts of its "add" op, `value` among them */
  added?: (item: Partial<T>) => { value: Row } & Row;
  /** a list whose Save says more than its fields */
  diff?: (saw: T, now: T, more?: unknown) => ItemSet | null;
  /** what a Save sends after one that had no answer (`lost`) was done and gave `had`. `lost`: all the parts of its op and
      what its answer said (`data`), and in `before` the one before it that ended the same way. */
  onTop?: (lost: ItemSet, had: T, saw: T, now: T, more?: unknown) => ItemSet | null;
};

const INVOICE_FIELDS = Object.keys(cleanInvoice(null)) as (keyof InvoiceSettings & string)[];

export const KINDS: { readonly [K in OneKind]: KindRule<One[K]> } = {
  goal: { key: "seen-goal", read: (v) => ({ amount: money(v && typeof v === "object" ? (v as { amount?: unknown }).amount : v) ?? 0 }), write: (v) => String(v.amount), fields: ["amount"] },
  qr: { key: STORE_QR_KEY, read: cleanQrPrefs, write: (v) => JSON.stringify(v), fields: ["logo", "color"] },
  invoice: { key: INVOICE_KEY, read: cleanInvoice, write: (v) => JSON.stringify(v), fields: INVOICE_FIELDS },
  pause: {
    key: MAINTENANCE_KEY,
    read: (v) => {
      const m = v && typeof v === "object" ? (v as { on?: unknown; ready?: unknown }) : {};
      return { on: m.on === true, ready: m.on === true && m.ready === true };
    },
    write: (v) => maintenanceText({ on: v.on, ready: v.ready, message: { en: "", ar: "" } }),
    fields: ["on"],
  },
  setup: setupKind,
  design: designRule,
  draft: draftRule,
  pages: pagesRule,
  themes: themesRule,
  themeFilters: themeFiltersRule,
};

const reminderList = (key: string): ListRule<Reminder> => ({
  key,
  clean: cleanReminder,
  groups: [["name"], ["amount", "unit"], ["channel"], ["discount"], ["active"]],
  newId: (rows) => rows.reduce((most, r) => Math.max(most, recordId(r.id) ?? 0), 0) + 1,
});
export const LISTS: { readonly [K in ListKind]: ListRule<Lists[K]> } = {
  reminders: reminderList("seen-reminders"),
  repurchase: reminderList("seen-repurchase"),
  discounts: discountList,
  products: productList,
  categories: categoryList,
  igDraft: draftList,
  orders: ordersList,
  reports: reportList,
};

/** Written here already, still saved the old way: the whole save (PUT /api/store) takes them, the two routes of the kinds
    refuse them */
export const SOON: readonly Kind[] = ["design", "draft", "pages", "themes", "themeFilters"];
/** The server's own: no kind, refused by the whole save, never sent to a page. The last order number and the last product id
    given; the record of the orders deleted, which an older page kept and Bastah has in a table (server/store/ownOrders.ts). */
export const SERVER_KEYS: readonly string[] = [ORDER_NUMBER_KEY, PRODUCT_LAST_ID, "seen-orders-deleted"];

export const KIND_NAMES = Object.keys(KINDS) as OneKind[];
const LIST_NAMES = Object.keys(LISTS) as ListKind[];
export const isKind = (k: unknown): k is Kind => typeof k === "string" && (Object.hasOwn(KINDS, k) || Object.hasOwn(LISTS, k));
export const isList = (k: Kind): k is ListKind => Object.hasOwn(LISTS, k);
export const keyOf = (k: Kind): string => (isList(k) ? LISTS[k].key : KINDS[k].key);
export const EVERY_KIND: readonly Kind[] = [...KIND_NAMES, ...LIST_NAMES];
/** The saved values that only go through here */
export const KIND_KEYS: readonly string[] = EVERY_KIND.filter((k) => !SOON.includes(k)).map(keyOf);

function parsed(text: string | null): unknown {
  try {
    return text === null ? null : JSON.parse(text);
  } catch {
    /* broken: as if nothing was saved */
    return null;
  }
}

const rowsIn = (v: unknown): Row[] => (Array.isArray(v) ? v.filter((x) => !!x && typeof x === "object" && !Array.isArray(x)) : []);
/** A list's items as saved, the removed ones too */
export const rowsOf = (text: string | null): Row[] => rowsIn(parsed(text));
export const isRemoved = (row: Row): row is Row & { removed: number } => typeof row.removed === "number";
/** The item in a row, or null: a removed one, or one that can't be read */
export const itemOf = <K extends ListKind>(kind: K, row: Row): Lists[K] | null => (isRemoved(row) ? null : (LISTS[kind].clean(row) as Lists[K] | null));
/** A list's items as the pages have them */
export function listOf<K extends ListKind>(kind: K, rows: readonly Row[]): Lists[K][] {
  const rule: ListRule<Lists[K]> = LISTS[kind];
  const list = rows.flatMap((r) => itemOf(kind, r) ?? []) as Lists[K][];
  return rule.tidy ? rule.tidy(list) : list;
}

/** A kind's value, each part of it checked */
export function checkKind<K extends Kind>(kind: K, v: unknown): Kinds[K] {
  const k: Kind = kind;
  return (isList(k) ? listOf(k, rowsIn(v)) : KINDS[k].read(v)) as Kinds[K];
}
/** A kind's value from the text it is saved as (null: nothing saved) */
export const readKind = <K extends Kind>(kind: K, text: string | null): Kinds[K] => checkKind(kind, parsed(text));

/** The id of a kind there is one of in each store */
export const ONE = "main";
