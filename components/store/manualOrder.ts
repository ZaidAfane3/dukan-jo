import { latin, plainAmount } from "../digits";
import type { SalesTax } from "../diwan/platformSettings";
import { roundFils } from "../moneyText";
import { ORDER_MAX, cleanProduct, recordId, type Order, type OrderItem, type Product } from "../records";
import { lineFacts, taxNumberAtSale, taxRegistered } from "../reportFacts";
import { isCity, ORDER_LIMITS, ownCities, SIZE_MAX, unitPrice } from "../safeOrder";
import { visibleLength } from "../safe";
import { jordanMobile } from "../phone";
import { fromFils, toFils } from "../storeNumbers";
import { hasExactly, same, TEMP_ID } from "./item";
import type { Row } from "./kinds";
import type { Did, Not } from "./ops";
import { addOwnOrder, cleanOwnOrder, madeBy, putOrder, setupOf, type OrderCtx, type OrderHeld, type OwnOrder } from "./ownOrders";
import { isObj } from "../isObj";

/* AN ORDER HE ADDS BY HAND («+ New order»): what its form asks, what is wrong with it, and the order it makes from his
   saved products. The form shows these answers and the server gives the same ones. */

export type ManualLine = { id: number; qty: number; size?: string };
/** The form as it is sent. `fee`: as he typed it. */
export type ManualForm = { customer: string; phone: string; way: "own" | "pickup"; city?: string; address?: string; fee?: string; pay: "cliq" | "cash"; note?: string; lines: ManualLine[] };
/** `total`: past what an order can be kept at */
export type ManualWrong = "name" | "phone" | "address" | "fee" | "products" | "total";

/** A fee of up to 999 with up to 3 decimals */
export const manualFeeOk = (text: string): boolean => /^\d{1,3}(\.\d{1,3})?$/.test(plainAmount(text));
/** The total in whole fils */
export const manualTotal = (lines: readonly { price: number; qty: number }[], fee: number): number => fromFils(lines.reduce((n, x) => n + toFils(x.price) * x.qty, 0) + toFils(fee));

const mobileOf = (phone: string) => jordanMobile(`0${latin(phone).replace(/\D/g, "")}`) || jordanMobile(phone);
const feeOf = (f: ManualForm) => (f.way === "pickup" ? 0 : roundFils(Number(plainAmount(f.fee ?? "")) || 0));
/** What can be added to it: his products not in the bin and with a price, hidden ones too */
export const canAdd = (p: Product): boolean => !p.deletedAt && unitPrice(p) !== null;
const priced = (f: ManualForm, products: readonly Product[]) =>
  f.lines.flatMap((l) => {
    const p = products.find((x) => x.id === l.id && canAdd(x));
    return p ? [{ p, l, price: unitPrice(p) as number }] : [];
  });
const totalOf = (f: ManualForm, products: readonly Product[]) => manualTotal(priced(f, products).map((x) => ({ price: x.price, qty: x.l.qty })), feeOf(f));

/** The boxes that are wrong */
export function manualWrong(f: ManualForm, products: readonly Product[]): ManualWrong[] {
  const out: ManualWrong[] = [];
  if (visibleLength(f.customer) < 2) out.push("name");
  if (!mobileOf(f.phone)) out.push("phone");
  if (f.way !== "pickup") {
    if (visibleLength(f.address ?? "") < 4) out.push("address");
    if (!manualFeeOk(f.fee ?? "")) out.push("fee");
  }
  if (!priced(f, products).length) out.push("products");
  else if (totalOf(f, products) > ORDER_LIMITS.total) out.push("total");
  return out;
}

/* what he typed, as the order keeps it. A city that is not in his list is left out. */
function manualWords(f: ManualForm, cities: { en: readonly string[]; ar: readonly string[] }) {
  const pickup = f.way === "pickup";
  return {
    customer: f.customer.trim(),
    phone: `0${mobileOf(f.phone)}`,
    fulfil: pickup ? ("pickup" as const) : ("delivery" as const),
    shipBy: f.way,
    ...(!pickup && isCity(f.city, cities) ? { city: f.city } : {}),
    ...(!pickup ? { address: (f.address ?? "").trim() } : {}),
    delivery: feeOf(f),
    pay: f.pay,
    ...(f.note?.trim() ? { note: f.note.trim() } : {}),
  };
}

export type ManualFrom = {
  products: readonly Product[];
  /** the cities his own delivery goes to */
  cities: { en: readonly string[]; ar: readonly string[] };
  /** Diwan's rates when the store is registered for sales tax, else null */
  tax: SalesTax | null;
  /** its tax number now, "" when not registered */
  taxNumber: string;
};
/** The order of a form with nothing wrong. Each line keeps its product's price, cost, tax rate and SKU as they are now. */
export function manualOrder(f: ManualForm, { products, cities, tax, taxNumber }: ManualFrom): Omit<Order, "id" | "status" | "created"> {
  const items: OrderItem[] = priced(f, products).map(({ p, l, price }) => ({
    id: p.id,
    name: p.name,
    qty: l.qty,
    price,
    ...(p.images?.[0] ? { image: p.images[0] } : {}),
    ...(l.size ? { size: l.size } : {}),
    ...lineFacts(p as unknown as Record<string, unknown>, l, tax),
  }));
  return { ...manualWords(f, cities), total: totalOf(f, products), items, channel: 0, taxNumber };
}

/* ---------------- its op ---------------- */

export type AddOrderOp = { op: "add"; kind: "orders"; id: string; value: ManualForm; expect: number };

const text = (v: unknown, max: number) => typeof v === "string" && v.length <= max;
/* the most lines one order takes: as many as a return of it can name (orderFacts.ts cleanPartLines) */
const LINES_MAX = 500;
const isLine = (l: unknown): boolean =>
  isObj(l) && hasExactly(l, ["id", "qty"], ["size"]) && recordId(l.id) !== null && Number.isSafeInteger(l.qty) && (l.qty as number) >= 1 && (l.qty as number) <= ORDER_LIMITS.qty && (l.size === undefined || text(l.size, SIZE_MAX.name));
const isForm = (v: unknown): v is ManualForm =>
  isObj(v) &&
  hasExactly(v, ["customer", "phone", "way", "pay", "lines"], ["city", "address", "fee", "note"]) &&
  text(v.customer, ORDER_MAX.customer) &&
  text(v.phone, 40) &&
  (v.way === "own" || v.way === "pickup") &&
  (v.pay === "cliq" || v.pay === "cash") &&
  (v.city === undefined || text(v.city, 60)) &&
  (v.address === undefined || text(v.address, ORDER_LIMITS.address)) &&
  (v.fee === undefined || text(v.fee, 20)) &&
  (v.note === undefined || text(v.note, ORDER_LIMITS.note)) &&
  Array.isArray(v.lines) &&
  v.lines.length <= LINES_MAX &&
  v.lines.every(isLine);

/* an order without the words a form may leave out */
function blank(o: OwnOrder): Row {
  const { city: _c, address: _a, note: _n, ...rest } = o;
  return rest;
}

/** For OPS. `expect`: the total he saw. `data.number`: the order's. Sent again by the same form it is the same order,
    with the words he changed since while it is still new: one that was a sale, or his preview's, is never rewritten. */
export const addOrder = {
  once: true as const,
  read: (v: Row): AddOrderOp | null =>
    hasExactly(v, ["op", "kind", "id", "value", "expect"]) && TEMP_ID.test(String(v.id)) && typeof v.expect === "number" && Number.isFinite(v.expect) && isForm(v.value) ? (v as AddOrderOp) : null,
  async run(held: OrderHeld, { id, value: form, expect }: AddOrderOp, ctx: OrderCtx): Promise<Did | Not> {
    const cities = ownCities((await setupOf(held))?.shipping?.cities);
    const had = await madeBy(held, id);
    if (had) {
      const again = cleanOwnOrder({ ...blank(had), ...manualWords(form, cities) });
      const lines = (had.items ?? []).map((it) => ({ id: it.id, qty: it.qty, size: it.size }));
      if (same(again, had) && same(lines, form.lines)) return { data: { number: had.id } };
      if (had.status !== "pending" || had.channel === 1 || ctx.facts.formSold) return { no: "changed", id: String(had.id) };
    }
    const ids = new Set(form.lines.map((l) => l.id));
    const products = (await held.rows("products")).flatMap((r) => (ids.has(r.id as number) && typeof r.removed !== "number" ? cleanProduct(r) ?? [] : [])).filter(canAdd);
    if ([...ids].some((x) => !products.some((p) => p.id === x))) return { no: "changed" };
    const wrong = manualWrong(form, products);
    if (wrong.length) return { no: "invalid", more: { fields: wrong } };
    const invoice = await held.value("invoice");
    const made = manualOrder(form, { products, cities, tax: taxRegistered(invoice) ? (ctx.facts.tax ?? null) : null, taxNumber: taxNumberAtSale(invoice) });
    if (Math.abs(made.total - expect) > 0.0005) return { no: "changed" };
    if (!had) return { data: { number: (await addOwnOrder(held, id, made, ctx)).id } };
    await putOrder(held, cleanOwnOrder({ ...blank(had), ...made }) ?? had);
    return { data: { number: had.id } };
  },
};
