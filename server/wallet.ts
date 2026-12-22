import type { QueryResultRow } from "pg";
import { CLIQ_LEVEL, levelOf, type WalletData, type WalletPay, type WalletRow } from "@/components/bastahCard";
import { SETTING_DEFAULTS, type CardSettings } from "@/components/diwan/platformSettings";
import { storeToday } from "@/components/records";
import { cleanSetup } from "@/components/safeAccount";
import { orderPays, savedPays, type Payment } from "@/components/safeOrder";
import { roundFils } from "@/components/moneyText";
import { factsOf, storePayment, type HistoryRow } from "@/components/orderHistory";
import { collectInPeriod, orderAt, type CountedOrder } from "@/components/storeNumbers";
import { dayNumberOfKey, dayNumberStart } from "@/components/jordanTime";
import { markedAt } from "@/components/closedMonths";
import { bookOf } from "./closedMarks";
import { db } from "./db";
import { readSettings } from "./settings";
import { giveStoreNumber, storeNumberText } from "./storeNumber";

/* The merchant's Wallet and his Bastah Card, worked out from the store's own orders (the card's rules:
   components/bastahCard.ts).

   What counts: the orders customers placed on the store (store_orders). An order the merchant added by hand lives only
   in his own saved data (store_data "seen-orders"), which his browser writes, so it is not counted here. A card or CliQ
   order whose payment he has not marked received is a test order (components/storeNumbers.ts isTestOrder: nothing was
   charged) and is not counted either. */

export type Q = { query: (sql: string, params?: unknown[]) => Promise<{ rows: QueryResultRow[] }> };
const pool = async (q?: Q): Promise<Q> => q ?? ((await db()) as unknown as Q);

/** An order that counts: not a card or CliQ order nobody marked paid (a test order) */
export const COUNTED = `NOT (o.payment_method IN ('card', 'cliq') AND o.payment_status <> 'paid')`;
/** The delivered orders each Bastah Card needs: Diwan's, the same for every store (owner, 14 Dec 2026: "no specific
    store will get its own specific number") */
export async function cardSettings(q?: Q): Promise<CardSettings> {
  /* through the caller's connection: one held in a snapshot never waits for a second (r2 PR #47) */
  const { bastah_card } = await readSettings(["bastah_card"] as const, await pool(q));
  return bastah_card ?? SETTING_DEFAULTS.bastah_card;
}

/** How many delivered orders a store has (its card's count) */
export async function deliveredCount(accountId: string | number, q?: Q): Promise<number> {
  const { rows } = await (await pool(q)).query(`SELECT count(*)::int AS n FROM store_orders o WHERE o.account_id = $1 AND o.status = 'delivered' AND ${COUNTED}`, [accountId]);
  return Number(rows[0]?.n ?? 0);
}

/** A store's card and whether CliQ is open to its customers: from the Silver card, or kept (cliq_kept): because the store
    had CliQ on before the cards came (written once by server/schema.ts), or because its card fell below Silver while
    CliQ was open and its only way to pay (keepCliqIfOnlyWay below) */
export async function cardOf(accountId: string | number, q?: Q, settings?: CardSettings) {
  const c = await pool(q);
  const [s, delivered, kept] = await Promise.all([
    settings ? Promise.resolve(settings) : cardSettings(c),
    deliveredCount(accountId, c),
    c.query(`SELECT 1 FROM cliq_kept WHERE account_id = $1`, [accountId]).then((r) => r.rows.length > 0),
  ]);
  const index = levelOf(delivered, s);
  return { delivered, index, kept, cliqOpen: index >= CLIQ_LEVEL || kept };
}

/** Whether a store's customers may pay by CliQ now (the checkout, the store's public page, the store save) */
export async function cliqOpenFor(accountId: string | number, q?: Q): Promise<boolean> {
  return (await cardOf(accountId, q)).cliqOpen;
}

/** The ways to pay with CliQ taken out when the store has not opened it yet */
export const gatePays = <P extends string>(pays: readonly P[], cliqOpen: boolean): P[] => (cliqOpen ? [...pays] : pays.filter((p) => p !== "cliq"));

/** Whether a store whose customers can pay `pays` now (what Bastah has on and it chose: safeOrder orderPays) has CliQ
    as its only way to pay: closing CliQ would leave its checkout refusing every order */
export const onlyCliq = (pays: readonly string[]): boolean => pays.includes("cliq") && pays.every((p) => p === "cliq");

/** Every published store with what decides its CliQ and its ways to pay: its chosen ways (shops.store_pays; undefined:
    never chose, every way Bastah has on), its delivered orders (its card's count) and whether CliQ is kept for it.
    Read by Diwan's settings save (the ways to pay and the card thresholds). */
export async function publishedPayState(q?: Q): Promise<{ id: string; chosen: Payment[] | undefined; delivered: number; kept: boolean }[]> {
  const { rows } = await (await pool(q)).query(
    `SELECT s.account_id, s.store_pays,
            EXISTS (SELECT 1 FROM cliq_kept k WHERE k.account_id = s.account_id) AS kept,
            (SELECT count(*)::int FROM store_orders o WHERE o.account_id = s.account_id AND o.status = 'delivered' AND ${COUNTED}) AS delivered
       FROM shops s WHERE s.published`,
  );
  return rows.map((r) => ({
    id: String(r.account_id),
    chosen: r.store_pays == null ? undefined : savedPays(String(r.store_pays).split(",")),
    delivered: Number(r.delivered ?? 0),
    kept: !!r.kept,
  }));
}

/** Keeps CliQ open for stores (cliq_kept) */
export async function keepCliq(c: Q, accountIds: readonly (string | number)[]): Promise<void> {
  if (!accountIds.length) return;
  await c.query(`INSERT INTO cliq_kept (account_id) SELECT unnest($1::bigint[]) ON CONFLICT DO NOTHING`, [accountIds.map(String)]);
}

/** CliQ closes for a store when its card falls below Silver (a delivered order refunded or moved back). A published store
    whose only way to pay is CliQ keeps it then (cliq_kept), so its customers can still order (owner, 15 Dec 2026: the
    safest for them). Only for a store CliQ was open to before the change: the caller checks that first (storeOrders
    keepCliqAfterUndelivered), so a store that never reached Silver can't open CliQ for good by moving an order back.
    `bastahOn`: the ways to pay Bastah has on now (storeOrders storePaysFrom). Run after the change, inside its
    transaction. */
export async function keepCliqIfOnlyWay(c: Q, accountId: string | number, bastahOn: readonly Payment[]): Promise<void> {
  if ((await cardOf(accountId, c)).cliqOpen) return;
  const { rows } = await c.query(`SELECT store_pays FROM shops WHERE account_id = $1 AND published`, [accountId]);
  if (!rows.length) return;
  const chosen = rows[0].store_pays == null ? undefined : savedPays(String(rows[0].store_pays).split(","));
  if (onlyCliq(orderPays(bastahOn, chosen))) await keepCliq(c, [accountId]);
}

/** A store order with its status history (order_status_history; empty: older than the history, read as it is now).
    `delivered`: the first time it was delivered, kept whatever happened after. */
export type WalletOrder = {
  id: string; number: number; status: string; pay: WalletPay; payment: string; total: number; placed: number; delivered: number | null; history: HistoryRow[];
};

/** Every store order of a store with its status history, cancelled and refunded ones too: it may have been a sale before */
async function walletOrders(accountId: string, c: Q): Promise<WalletOrder[]> {
  const [orders, hist, marks] = await Promise.all([
    c.query(
      `SELECT o.id, o.number, o.status, o.payment_method, o.payment_status, o.total, o.created_at,
              COALESCE(o.first_delivered_at, o.delivered_at, CASE WHEN o.status = 'delivered' THEN COALESCE(o.ship_at, o.updated_at) END) AS delivered
         FROM store_orders o
        WHERE o.account_id = $1`,
      [accountId],
    ),
    c.query(`SELECT id, store_order_id, field, from_value, to_value, changed_at FROM order_status_history WHERE account_id = $1 AND source = 'store' ORDER BY id`, [accountId]),
    bookOf(accountId, c),
  ]);
  const by = new Map<string, HistoryRow[]>();
  for (const r of hist.rows) {
    const k = String(r.store_order_id);
    const list = by.get(k) ?? [];
    /* at the moment the closed months' marks count it (markedAt) */
    list.push({ field: r.field === "payment" ? "payment" : "status", from: r.from_value == null ? null : String(r.from_value), to: String(r.to_value), at: markedAt(marks, "h", Number(r.id), new Date(r.changed_at).getTime()) });
    by.set(k, list);
  }
  return orders.rows.map((r) => ({
    id: String(r.id),
    number: Number(r.number),
    status: String(r.status),
    pay: r.payment_method as WalletPay,
    payment: String(r.payment_status),
    total: Number(r.total),
    placed: new Date(r.created_at).getTime(),
    delivered: r.delivered ? new Date(r.delivered).getTime() : null,
    history: by.get(String(r.id)) ?? [],
  }));
}

/** The most rows the Wallet's table gets; the table says how many older ones were left out */
const ROWS_MAX = 300;

/** Everything the merchant's Wallet shows (GET /api/wallet), for the Jordan days from `from` to `to` (inclusive) */
export async function walletOf(accountId: string, from: string, to: string): Promise<WalletData> {
  const c = await pool();
  const now = Date.now();
  const s = await cardSettings(c);
  const [{ payment_methods }, shop, setupRow, card, every] = await Promise.all([
    readSettings(["payment_methods"] as const),
    c.query(`SELECT COALESCE(NULLIF(name, ''), slug, '') AS name, store_number FROM shops WHERE account_id = $1`, [accountId]),
    c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-setup'`, [accountId]),
    cardOf(accountId, c, s),
    walletOrders(accountId, c),
  ]);
  /* the period's end: the end of `to`, or now for one running to today */
  const end = Math.min(now, dayNumberStart((dayNumberOfKey(to) ?? 0) + 1));
  const inPeriod = (t: number) => {
    const d = storeToday(new Date(t));
    return d >= from && d <= to;
  };

  /* what customers paid in the period: each order on the day it first became a sale (walletSaleAt: the day Reports and
     its files count it on), which it stays even if refunded later (owner, 19 Dec 2026: last week's data never changes) */
  const byPay: Record<WalletPay, number> = { cash: 0, cliq: 0, card: 0 };
  let cashToCollect = 0;
  for (const o of every) {
    const saleAt = walletSaleAt(o);
    const sold = saleAt !== null && inPeriod(saleAt);
    if (sold) byPay[o.pay] = roundFils(byPay[o.pay] + o.total);
    /* cash orders placed in the period still on their way at its end and not already a sale in it (owner, 19-20 Dec
       2026, R17/R24: Reports' Payments "Still to collect", the one rule storeNumbers collectInPeriod; a sale moved back
       is in the period's sales, never counted again here) */
    if (o.pay === "cash" && collectInPeriod(inPeriod(o.placed), sold, walletOrderAt(o, end))) cashToCollect = roundFils(cashToCollect + o.total);
  }
  const sales = roundFils(byPay.cash + byPay.cliq + byPay.card);

  /* the table: the orders placed in the period that count (COUNTED) and were not cancelled, newest first; past ROWS_MAX
     the oldest are left out and the table says how many (rowsCut) */
  const listed = every
    .filter((o) => o.status !== "cancelled" && !(o.pay !== "cash" && o.payment !== "paid") && inPeriod(o.placed))
    .sort((a, b) => b.placed - a.placed || b.number - a.number);
  const shown = listed.slice(0, ROWS_MAX);
  const names = shown.length
    ? new Map(
        (await c.query(`SELECT id, customer_name FROM store_orders WHERE account_id = $1 AND id = ANY($2::bigint[])`, [accountId, shown.map((o) => o.id)])).rows.map(
          (r) => [String(r.id), String(r.customer_name ?? "")] as const,
        ),
      )
    : new Map<string, string>();
  const rows: WalletRow[] = shown.map((o) => ({
    n: o.number,
    customer: names.get(o.id) ?? "",
    pay: o.pay,
    amount: o.total,
    ...(o.status === "refunded" ? { back: true as const } : {}),
    at: o.placed,
  }));

  /* his ways to pay now: what Bastah has on and he chose, CliQ only once it is open to him */
  const setup = cleanSetup(parseJson(setupRow.rows[0]?.value));
  const bastahOn = (["cliq", "cash", "card"] as const).filter((p) => (payment_methods as unknown as Record<string, { on: boolean }>)[p === "cash" ? "cod" : p]?.on);
  const pays = gatePays(orderPays(bastahOn as Payment[], setup?.pays), card.cliqOpen) as WalletPay[];

  /* his store number (server/storeNumber.ts), on his Bastah Card; never his account id. A shop row without one yet (made
     a moment ago) gets it now. */
  const storeNumber = shop.rows[0] ? (shop.rows[0].store_number ?? (await giveStoreNumber(c, accountId))) : null;
  return {
    store: { name: String(shop.rows[0]?.name ?? ""), number: storeNumberText(storeNumber) },
    settings: { silver: s.silver, gold: s.gold, black: s.black },
    level: { delivered: card.delivered, index: card.index, cliqOpen: card.cliqOpen, kept: card.kept },
    period: { from, to, today: storeToday(), sales, byPay, cashToCollect },
    pays,
    rows,
    rowsCut: listed.length - shown.length,
    now,
  };
}

/** The day a store order first became a sale, as Reports dates it (components/orderHistory.ts factsOf soldAt, from its
    status history; whatever it is now); an order older than the history as it is now: delivered on its delivery day,
    a card or CliQ order marked paid on the day it was placed; null: never a sale */
export function walletSaleAt(o: WalletOrder): number | null {
  if (o.history.length) {
    const now = { status: o.status as CountedOrder["status"], channel: 1 as const, pay: o.pay, payment: storePayment(o.pay, o.status, o.payment), created: o.placed };
    return factsOf(now, o.history, [], true).soldAt ?? null;
  }
  if (o.status === "refunded" || o.status === "cancelled") return null;
  if (o.pay !== "cash" && o.payment !== "paid") return null;
  if (o.status === "delivered") return o.delivered;
  return o.pay !== "cash" ? o.placed : null;
}

/** A store order as it stood just before `t` (storeNumbers orderAt, from its status history), as the pages' rules read
    it (a store order, channel 1) */
export function walletOrderAt(o: WalletOrder, t: number): CountedOrder {
  const now = { status: o.status as CountedOrder["status"], channel: 1 as const, pay: o.pay, payment: storePayment(o.pay, o.status, o.payment), created: o.placed };
  const facts = o.history.length ? factsOf(now, o.history, [], true) : undefined;
  return orderAt({ ...now, ...(facts ? { facts } : {}) } as unknown as CountedOrder, t);
}

function parseJson(v: unknown): unknown {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}
