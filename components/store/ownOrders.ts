import { ARCHIVE_BATCH, inArchive, type ArchiveSetting } from "../orderArchive";
import { cleanDeleteReason, deleteReasonOk, everSale } from "../orderDeleteRule";
import { highestOrderNumber, lastOrderNumber, ORDER_NUMBER_KEY, ORDER_NUMBER_START } from "../orderNumbers";
import { stockLines } from "../orderStock";
import { sumLines, type StockLine } from "../stockLines";
import { STATUS_KEYS, type InvoiceSettings, type StatusKey } from "../orderKeys";
import { cleanOrder, countCouponUse, recordId, time, type Order } from "../records";
import { countDiscountUses } from "../discounts";
import { cleanLine } from "../safe";
import { cleanSetup } from "../safeAccount";
import { holdsStockAfter } from "../safeOrder";
import type { SavedSetup } from "../setup";
import type { SalesTax } from "../diwan/platformSettings";
import type { Outcome } from "./backend";
import { hasExactly, TEMP_ID } from "./item";
import type { ListRule, Row } from "./kinds";
import { MANY, orderLines, orderStock, type OrderLine } from "./products";
import type { Did, Not } from "./ops";
import type { PreviewSettings } from "./previewOrder";
import { isObj } from "../isObj";

/* THE ORDERS A MERCHANT KEEPS HIMSELF: added by hand (channel 0: never touches stock or a discount's uses) or placed in
   his own store preview (channel 1: takes its stock once confirmed). Each change is one op: the status, the stock, the
   uses and the archive's marks go together or not at all. The same for the server, the tour and a guest. A new one is
   made in manualOrder.ts and previewOrder.ts. */

/** What an Undo of a delete puts back */
export type DeletedFrom = Pick<Order, "status" | "held" | "boardAt" | "doneAt" | "archived">;
export type OwnOrder = Order & {
  /** only beside `deletedWhy` */
  deletedFrom?: DeletedFrom;
  /** the temporary id of the form or the checkout that made it: sent again, it is the same order */
  form?: string;
};

const MARKS = ["boardAt", "doneAt", "archived"] as const;

function cleanDeletedFrom(v: unknown): DeletedFrom | null {
  if (!isObj(v) || !(STATUS_KEYS as readonly unknown[]).includes(v.status)) return null;
  return {
    status: v.status as StatusKey,
    ...(typeof v.held === "boolean" ? { held: v.held } : {}),
    ...Object.fromEntries(MARKS.flatMap((k) => (time(v[k], 0) ? [[k, time(v[k], 0)]] : []))),
  };
}

export function cleanOwnOrder(row: Row): OwnOrder | null {
  const o = cleanOrder(row);
  if (!o) return null;
  const from = o.deletedWhy ? cleanDeletedFrom(row.deletedFrom) : null;
  /* (its phone is read until it stays the same) */
  return { ...o, phone: cleanLine(o.phone, 20), ...(from ? { deletedFrom: from } : {}), ...(typeof row.form === "string" && TEMP_ID.test(row.form) ? { form: row.form } : {}) };
}

/** The list for LISTS. No groups: changed by its own ops only. */
export const ordersList: ListRule<OwnOrder> = { key: "seen-orders", clean: cleanOwnOrder, groups: [] };

/* ---------------- the rule ---------------- */

const ended = (s: StatusKey) => s === "cancelled" || s === "refunded";
/** Whether it holds its stock now. Older preview orders have no `held`: they took it when they were placed. */
export const holdsStock = (o: Order): boolean => o.channel === 1 && o.held !== false && !ended(o.status);

/** The order as it becomes, and what its stock and its discounts' uses must do */
export type OwnChange = { next: OwnOrder; stock: "take" | "give" | null; uses: 1 | -1 | 0 };

export function ownMove(o: OwnOrder, to: StatusKey, now: number): OwnChange {
  const local = o.channel === 1;
  const held = holdsStock(o);
  const holds = local && holdsStockAfter({ pay: o.pay }, held, o.status, to);
  const { archived: _a, boardAt: _b, doneAt: _d, deletedWhy: _w, deletedFrom: _f, ...rest } = o;
  return {
    next: { ...rest, status: to, ...(to === "delivered" ? { doneAt: now } : {}), ...(local ? { held: holds } : {}) },
    stock: held === holds ? null : holds ? "take" : "give",
    uses: !local || ended(o.status) === ended(to) ? 0 : ended(to) ? -1 : 1,
  };
}

/** Deleted: it stays in the archive as a cancelled order (a refunded one stays refunded) with the reason on it */
export function ownDelete(o: OwnOrder, why: string, now: number): OwnChange & { stock: "give" | null; uses: -1 | 0 } {
  const { boardAt, doneAt, archived, ...rest } = o;
  const from: DeletedFrom = {
    status: o.status,
    ...(o.held !== undefined ? { held: o.held } : {}),
    ...(boardAt ? { boardAt } : {}),
    ...(doneAt ? { doneAt } : {}),
    ...(archived ? { archived } : {}),
  };
  return {
    next: { ...rest, status: ended(o.status) ? o.status : "cancelled", archived: now, ...(o.channel === 1 ? { held: false } : {}), deletedWhy: why, deletedFrom: from },
    stock: holdsStock(o) ? "give" : null,
    uses: o.channel === 1 && !ended(o.status) ? -1 : 0,
  };
}

/** The delete undone: as it was before. Null when it is not deleted any more. */
export function ownUndelete(o: OwnOrder): (OwnChange & { stock: "take" | null; uses: 1 | 0 }) | null {
  const { archived: _a, boardAt: _b, doneAt: _d, held: _h, deletedWhy, deletedFrom, ...rest } = o;
  if (!deletedWhy || !deletedFrom) return null;
  const next: OwnOrder = { ...rest, ...deletedFrom };
  return { next, stock: holdsStock(next) ? "take" : null, uses: next.channel === 1 && !ended(next.status) ? 1 : 0 };
}

/** Into the archive (`on`), or back on the board. The same order when it is there already; null when it can't go: not
    delivered, or not in the archive. Its status stays. */
export function ownArchive(o: OwnOrder, on: boolean, setting: ArchiveSetting, now: number): OwnOrder | null {
  /* one in the archive can be put back while the archive is off too */
  const there = inArchive(o, { ...setting, on: true }, now);
  if (on) {
    if (there) return o;
    const { boardAt: _b, ...rest } = o;
    return o.status === "delivered" ? { ...rest, archived: now } : null;
  }
  if (!there) return null;
  const { archived: _a, deletedWhy: _w, deletedFrom: _f, ...rest } = o;
  return { ...rest, boardAt: now };
}

/** The number of a new order: after every one ever given. `store`: the highest of the public store's orders. */
export const nextNumber = (own: readonly Row[], last: unknown, store = 0): number => Math.max(ORDER_NUMBER_START, lastOrderNumber(last), highestOrderNumber([...own]), store) + 1;

/** What the server's books keep of a change of an order. `step`: its status history and its refund (server/reportData.ts
    noteStatusMove). `record`: its record as deleted, with the reason; null: the record goes. */
export function orderBooks(before: OwnOrder | null, next: OwnOrder): { step?: { from: StatusKey | null; to: StatusKey; total: number }; record?: string | null } {
  const from = before?.status ?? null;
  return {
    ...(from !== next.status ? { step: { from, to: next.status, total: next.total } } : {}),
    ...(before?.deletedWhy !== next.deletedWhy ? { record: next.deletedWhy ?? null } : {}),
  };
}

/* ---------------- the stock and the uses ---------------- */

const withTook = (o: OwnOrder, lines: readonly OrderLine[]): OwnOrder => ({
  ...o,
  items: o.items?.map((it, at) => {
    const x = lines.find((l) => l.at === at);
    const { tookColours: _c, ...line } = it;
    return x ? { ...line, took: x.took, ...(x.tookColours ? { tookColours: x.tookColours } : {}) } : it;
  }),
});

/** The saved discounts after an order's uses are counted (1) or given back (-1): by its discounts' ids, or an older
    order's coupon code */
export function countUses(rows: readonly Row[], o: Pick<Order, "discounts" | "coupon">, by: 1 | -1): readonly Row[] {
  if (o.discounts) return countDiscountUses([...rows], o.discounts, { by }) as Row[];
  return o.coupon ? (countCouponUse([...rows], o.coupon.code, { by }) as Row[]) : rows;
}

/* ---------------- the ops ---------------- */

type OrderKind = "orders" | "products" | "discounts" | "categories";
/** What the orders' ops use of `Held` (ops.ts) */
export type OrderHeld = {
  value: (kind: "invoice") => Promise<InvoiceSettings>;
  rows: (kind: OrderKind) => Promise<readonly Row[]>;
  setRows: (kind: OrderKind, rows: readonly Row[]) => void;
  text: (key: string) => Promise<string | null>;
  put: (key: string, text: string) => void;
};
/** The orders' lines of `Facts` (ops.ts) */
export type OrderFacts = {
  /** Diwan has product colours off */
  coloursOff?: boolean;
  /** Diwan's switch and the store's own hours. Not known: nothing is archived. */
  archive?: ArchiveSetting;
  /** the tour's returns: why an order can't move now */
  hold?: (o: Order, to: StatusKey) => string | null;
  /** the highest number of the public store's orders */
  storeNumber?: number;
  /** the order this form made was a sale since, as its history says */
  formSold?: boolean;
  /** Diwan's sales tax rates; not known: an added order's lines keep none */
  tax?: SalesTax;
  preview?: PreviewSettings;
};
export type OrderCtx = { now: number; facts: OrderFacts };

type OrderOp<O extends string, P> = P & { op: O; kind: "orders"; id: string };
export type MoveOp = OrderOp<"move", { moves: { id: number; from: StatusKey; to: StatusKey }[] }>;
export type DeleteOp = OrderOp<"delete", { from: StatusKey; reason: string }>;
export type UndeleteOp = OrderOp<"undelete", object>;
export type ArchiveOp = OrderOp<"archive", { ids: number[]; on: boolean }>;

/** The most orders one move takes */
export const MOVE_BATCH = 100;
const isStatus = (v: unknown): v is StatusKey => (STATUS_KEYS as readonly unknown[]).includes(v);
/* the numbers named, each once, under the address of the one or MANY */
const numbersOk = (id: string, numbers: unknown[], most: number) =>
  numbers.length > 0 && numbers.length <= most && numbers.every((n) => recordId(n) !== null) && new Set(numbers).size === numbers.length && (id === MANY || (numbers.length === 1 && id === String(numbers[0])));
/* the one order an op is for, its number written the one way it can be: the server asks its history by the same id */
const oneOrder = (id: unknown) => numbersOk(String(id), [Number(id)], 1);

export async function findOrder(held: OrderHeld, id: number): Promise<OwnOrder | null> {
  const row = (await held.rows("orders")).find((r) => r.id === id);
  return row ? cleanOwnOrder(row) : null;
}
/** The order in its place: the row findOrder reads, never another one saved with the same number */
export async function putOrder(held: OrderHeld, o: OwnOrder): Promise<void> {
  const rows = await held.rows("orders");
  const at = rows.findIndex((r) => r.id === o.id);
  held.setRows("orders", rows.map((r, i) => (i === at ? o : r)));
}

/* the most lines of each kind an answer names: it has to stay short enough to be kept with its change (server/store/change.ts) */
const SAID_LINES = 75;
/* and of one order: no message names more (orderStock.ts stockLines) */
const SAID_OF_ONE = 20;
type Refused = { id: number; why: string; short?: StockLine[] };
/* some may be refused while the others are done, each with its own reason and the products it is short of (`short`, by
   order number). None done: one that was changed elsewhere speaks first, as that answer brings his page up to date. */
function answer(asked: number, refused: Refused[], notBack: StockLine[] = []): Did | Not {
  const without = refused.filter((r) => r.short?.length);
  const short: Record<string, StockLine[]> = {};
  /* (one product at least of each) */
  let room = Math.max(0, SAID_LINES - without.length);
  for (const r of without) {
    short[r.id] = sumLines(r.short ?? []).slice(0, Math.min(1 + room, SAID_OF_ONE));
    room -= short[r.id].length - 1;
  }
  const said = { ...(without.length ? { short } : {}), ...(notBack.length ? { notBack: sumLines(notBack).slice(0, SAID_LINES) } : {}) };
  const outcomes = Object.fromEntries(refused.map((r) => [r.id, r.why]));
  if (refused.length < asked) return { ...(refused.length ? { outcomes } : {}), data: said };
  const first = refused.find((r) => r.why === "changed") ?? refused[0];
  return { no: first.why, id: String(first.id), more: { ...said, ...(asked > 1 ? { outcomes } : {}) } };
}

/** Why the order `id` of a move was not moved, as the answer says it, and the products it is short of; null: it was */
export function notMoved(r: Outcome, id: number): { why?: string; short: StockLine[] } | null {
  const said: Record<string, unknown> = r.result === "ok" ? { ...r.data, outcomes: r.outcomes } : ("said" in r && r.said) || {};
  const own = (k: string): unknown => (isObj(said[k]) ? said[k][id] : undefined);
  const why = own("outcomes");
  if (r.result === "ok" && !why) return null;
  return { why: typeof why === "string" ? why : r.result === "refused" ? r.code : r.result, short: stockLines(own("short")) };
}

/* an order's change written with its stock and its uses; too little stock: nothing is */
async function change(held: OrderHeld, was: OwnOrder, { next, stock, uses }: OwnChange, coloursOff?: boolean): Promise<{ notBack: StockLine[] } | { short: StockLine[] }> {
  const lines = stock ? orderLines(was.items ?? []) : [];
  let done = next;
  let notBack: StockLine[] = [];
  if (lines.length) {
    const r = orderStock(await held.rows("products"), lines, stock === "take", coloursOff);
    if (!r.ok) return { short: r.short };
    held.setRows("products", r.products);
    if (stock === "take") done = withTook(next, r.lines);
    notBack = r.notBack;
  }
  if (uses) held.setRows("discounts", countUses(await held.rows("discounts"), was, uses));
  await putOrder(held, done);
  return { notBack };
}

/** The ops of an order that is there, for OPS */
export const orderOps = {
  /** One order, or many: each from the stage it was seen at. Those refused stay as they are, the others go on. */
  move: {
    read(v: Row): MoveOp | null {
      if (!hasExactly(v, ["op", "kind", "id", "moves"]) || !Array.isArray(v.moves)) return null;
      if (!v.moves.every((m) => isObj(m) && hasExactly(m, ["id", "from", "to"]) && isStatus(m.from) && isStatus(m.to))) return null;
      return numbersOk(String(v.id), v.moves.map((m: Row) => m.id), MOVE_BATCH) ? (v as MoveOp) : null;
    },
    async run(held: OrderHeld, op: MoveOp, { now, facts }: OrderCtx): Promise<Did | Not> {
      const refused: Refused[] = [];
      const notBack: StockLine[] = [];
      for (const { id, from, to } of op.moves) {
        const o = await findOrder(held, id);
        if (o?.status === to) continue;
        const why = o?.status !== from ? "changed" : facts.hold?.(o, to);
        if (!o || why) {
          refused.push({ id, why: why || "changed" });
          continue;
        }
        const r = await change(held, o, ownMove(o, to, now), facts.coloursOff);
        if ("short" in r) refused.push({ id, why: "no-stock", short: r.short });
        else notBack.push(...r.notBack);
      }
      return answer(op.moves.length, refused, notBack);
    },
  },
  /** Never one that was a sale. The server asks its history too, before this. */
  delete: {
    read: (v: Row): DeleteOp | null => (hasExactly(v, ["op", "kind", "id", "from", "reason"]) && oneOrder(v.id) && isStatus(v.from) && typeof v.reason === "string" && deleteReasonOk(v.reason) ? (v as DeleteOp) : null),
    async run(held: OrderHeld, op: DeleteOp, { now, facts }: OrderCtx): Promise<Did | Not> {
      const o = await findOrder(held, Number(op.id));
      if (o?.deletedWhy) return {};
      if (!o || o.status !== op.from) return { no: "changed" };
      if (everSale(o)) return { no: "sold" };
      const r = await change(held, o, ownDelete(o, cleanDeleteReason(op.reason), now), facts.coloursOff);
      return answer(1, [], "notBack" in r ? r.notBack : []);
    },
  },
  /** The Undo of a delete, while it is still deleted and there is enough stock. Put back or moved since: "changed". */
  undelete: {
    read: (v: Row): UndeleteOp | null => (hasExactly(v, ["op", "kind", "id"]) && oneOrder(v.id) ? (v as UndeleteOp) : null),
    async run(held: OrderHeld, op: UndeleteOp, { facts }: OrderCtx): Promise<Did | Not> {
      const o = await findOrder(held, Number(op.id));
      const back = o && ownUndelete(o);
      if (!back) return { no: "changed" };
      const r = await change(held, o, back, facts.coloursOff);
      return "short" in r ? { no: "no-stock", more: { short: r.short } } : {};
    },
  },
  /** Into the archive, or back on the board */
  archive: {
    read: (v: Row): ArchiveOp | null => (hasExactly(v, ["op", "kind", "id", "ids", "on"]) && typeof v.on === "boolean" && Array.isArray(v.ids) && numbersOk(String(v.id), v.ids, ARCHIVE_BATCH) ? (v as ArchiveOp) : null),
    async run(held: OrderHeld, op: ArchiveOp, { now, facts }: OrderCtx): Promise<Did | Not> {
      const setting = facts.archive ?? { on: false, hours: 0 };
      if (op.on && !setting.on) return { no: "off" };
      const refused: Refused[] = [];
      for (const id of op.ids) {
        const o = await findOrder(held, id);
        const next = o && ownArchive(o, op.on, setting, now);
        if (!next) refused.push({ id, why: "changed" });
        else if (next !== o) await putOrder(held, next);
      }
      return answer(op.ids.length, refused);
    },
  },
};

/** A new order at the front of the list under the next number, with that number kept. Its `form` is the op's id. */
export async function addOwnOrder(held: OrderHeld, form: string, made: Row, { now, facts }: OrderCtx): Promise<OwnOrder> {
  const rows = await held.rows("orders");
  const id = nextNumber(rows, await held.text(ORDER_NUMBER_KEY), facts.storeNumber);
  const o = cleanOwnOrder({ ...made, id, status: "pending", created: now, form }) as OwnOrder;
  held.put(ORDER_NUMBER_KEY, String(id));
  held.setRows("orders", [o, ...rows]);
  return o;
}
/** The store's setup as saved (its delivery and ways to pay) */
export async function setupOf(held: OrderHeld): Promise<SavedSetup | null> {
  try {
    return cleanSetup(JSON.parse((await held.text("seen-setup")) ?? "null"));
  } catch {
    return null;
  }
}
/** The order this form or checkout already made */
export async function madeBy(held: OrderHeld, form: string): Promise<OwnOrder | null> {
  const row = (await held.rows("orders")).find((r) => r.form === form);
  return row ? cleanOwnOrder(row) : null;
}
