/* For the tests of his own orders only: their list and their ops in the tables, as the pages and the server will have
   them, over a store kept here. */
import type { Product } from "../records";
import { addOrder } from "./manualOrder";
import { LISTS, type Row } from "./kinds";
import { holdOver, OPS, readOp, runOps, type Did, type Not, type Op, type OpRule } from "./ops";
import { orderOps, ordersList, type OrderFacts, type OwnOrder } from "./ownOrders";
import { productList } from "./products";
import { previewOrder } from "./previewOrder";

export const NOW = Date.UTC(2026, 11, 24, 9);

const lists = LISTS as unknown as Record<string, unknown>;
const any = (key: string) => ({ key, clean: (r: Row) => r, groups: [] });
Object.assign(lists, { orders: ordersList, products: productList, discounts: any("seen-coupons"), categories: any("seen-categories") });
(OPS as Record<string, Readonly<Record<string, OpRule>>>).orders = { ...orderOps, add: addOrder, preview: previewOrder } as unknown as Record<string, OpRule>;

/** What is saved in the store */
export const saved: Record<string, string> = {};
export const clear = () => Object.keys(saved).forEach((k) => Reflect.deleteProperty(saved, k));
export const orders = (): OwnOrder[] => (JSON.parse(saved["seen-orders"] ?? "[]") as Row[]).flatMap((r) => ordersList.clean(r) ?? []);
export const order = (id: number): OwnOrder => orders().find((o) => o.id === id) as OwnOrder;
export const products = (): Row[] => JSON.parse(saved["seen-products"] ?? "[]");
export const discounts = (): Row[] => JSON.parse(saved["seen-coupons"] ?? "[]");

/** Asked as a page asks it: through JSON, read, done whole or not at all. "invalid": not an op. */
export async function ask(op: string, id: string | number, parts: object, facts: OrderFacts = {}, now = NOW): Promise<Did | Not> {
  const read = readOp(JSON.parse(JSON.stringify({ op, kind: "orders", id: String(id), ...parts })));
  if (!read) return { no: "not an op" };
  const held = holdOver(async (key) => saved[key] ?? null, now);
  const r = await runOps(held, [read] as Op[], { now, facts: facts as never });
  if (!("no" in r)) for (const w of await held.written()) saved[w.key] = w.text;
  return r;
}
export const move = (id: number, from: string, to: string, facts: OrderFacts = {}, now = NOW) => ask("move", id, { moves: [{ id, from, to }] }, facts, now);

export const product = (id: number, more: Partial<Product> & Record<string, unknown> = {}): Row => ({ id, name: `P${id}`, price: 10, sale: null, quantity: 10, images: [], categories: [], ...more });

