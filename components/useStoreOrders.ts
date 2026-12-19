"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { demoActive, storageEventIs } from "./demoSandbox";
import { serverMode } from "./notifications";
import { SAVES_CONFIRMED } from "./serverSync";
import { cleanOrder, cleanProduct, FREE_DELIVERY_OFFER, parseList, type Product } from "./records";
import type { OrderCommission } from "./sectionNumbers";
import type { CountedOrder } from "./storeNumbers";
import { timeoutSignal } from "./timeoutSignal";
import { cleanFacts, type OrderFacts, type WithFacts } from "./orderFacts";
import { SHIP_LEVELS, type ShipLevel } from "./diwan/platformSettings";
import { STORE_ORDERS_PAGES } from "./orderCut";

/* The orders and products the merchant's numbers are worked out from (the home page and Reports, storeNumbers.ts): the
   orders kept in his browser ("seen-orders": added by hand, or from his own store preview) and, for a signed-in store,
   the orders customers placed on his public store, kept on Bastah's server (GET /api/orders, the same list the Orders
   page shows). Without the server's ones the home page and Reports showed 0 orders while the Orders page had them. */

/** A store order as the Orders page and the numbers read it: serverId is its id on the server, payment "test" means it
    was placed while payment is not open (nothing was charged). */
/* `speedName`: his own courier's option the order goes with, as he named it (left out: standard, or not his courier) */
/* commissionBp: the commission rate kept with the order on the server; commission, commissionAnswered, commissionAt: a
   delivered order's commission as the Wallet counts it, whether Bastah's answer to an objection set it, and the time it
   counts from (server/storeOrders.ts MerchantStoreOrder) */
/* facts: what its status history says and the fee a free delivery waived (components/orderFacts.ts), when the server
   sent them */
export type StoreOrderRow = CountedOrder & { serverId?: string; ship?: Ship; speedName?: { en: string; ar: string } } & OrderCommission & WithFacts;

/** The commission parts of a server row, each checked */
function commissionPartsOf(r: Record<string, unknown>): OrderCommission {
  const num = (v: unknown, max: number) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;
  return {
    ...(num(r.commissionBp, 10_000) ? { commissionBp: r.commissionBp as number } : {}),
    ...(num(r.commission, 1e9) ? { commission: r.commission as number } : {}),
    ...(r.commissionAnswered === true ? { commissionAnswered: true as const } : {}),
    ...(r.commissionAnswered === true && num(r.commissionAnsweredAt, 8.64e15) && (r.commissionAnsweredAt as number) > 0 ? { commissionAnsweredAt: r.commissionAnsweredAt as number } : {}),
    ...(num(r.commissionAt, 8.64e15) && (r.commissionAt as number) > 0 ? { commissionAt: r.commissionAt as number } : {}),
  };
}

/** Bastah Ship's delivery of a store order, when Bastah Ship delivers it (staff mark it in Diwan), and the speed it goes
    at (an older order, or an answer without it: standard) */
export type Ship = { state: "waiting" | "delivered" | "failed"; note?: string; at?: number; level: ShipLevel };
function shipOf(v: unknown): { ship?: Ship } {
  if (!v || typeof v !== "object") return {};
  const s = v as Record<string, unknown>;
  if (s.state !== "waiting" && s.state !== "delivered" && s.state !== "failed") return {};
  return { ship: { state: s.state, ...(typeof s.note === "string" && s.note ? { note: s.note.slice(0, 300) } : {}), ...(typeof s.at === "number" ? { at: s.at } : {}), level: SHIP_LEVELS.includes(s.level as ShipLevel) ? (s.level as ShipLevel) : "standard" } };
}

function speedNameOf(v: unknown): { speedName?: { en: string; ar: string } } {
  const n = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  return n && typeof n.en === "string" && typeof n.ar === "string" ? { speedName: { en: n.en.slice(0, 60), ar: n.ar.slice(0, 60) } } : {};
}

const factsPart = (v: unknown): WithFacts => {
  const facts = cleanFacts(v);
  return facts ? { facts } : {};
};

/** The facts the server sent for the orders he keeps himself (GET /api/orders?all=1 `handFacts`), by their number */
export function handFactsOf(v: unknown): Map<number, OrderFacts> {
  const out = new Map<number, OrderFacts>();
  if (!v || typeof v !== "object") return out;
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    const n = Number(k);
    const facts = cleanFacts(x);
    if (Number.isSafeInteger(n) && n > 0 && facts) out.set(n, facts);
  }
  return out;
}

/** His browser's orders with the facts the server read for them (never kept in his browser's copy): every one of them,
    added by hand or from his own store preview (the server's store orders come apart, with their own facts, by
    serverRows), so a preview order is dated by its sale day and refunds like any other (owner, 19 Dec 2026) */
export const withHandFacts = (orders: CountedOrder[], facts: Map<number, OrderFacts>): StoreOrderRow[] =>
  facts.size ? orders.map((o) => (facts.has(o.id) ? { ...o, facts: facts.get(o.id) } : o)) : orders;

/** His browser's orders as the numbers read them: with their facts (withHandFacts); in the platform tour its made-up
    store orders (channel 1) are store orders Bastah counts commission on, as the tour's Wallet does. Outside the tour a
    channel-1 order kept in his browser is from his own store preview: no commission, as in the Wallet. */
export const localRows = (orders: CountedOrder[], facts: Map<number, OrderFacts>, tour: boolean): StoreOrderRow[] => {
  const rows = withHandFacts(orders, facts);
  return tour ? rows.map((o) => (o.channel === 1 ? { ...o, store: true as const, ...tourFacts(o) } : o)) : rows;
};

/* The Bastah Ship fee and his own courier's of the tour's made-up store (demoData.ts), for its free delivery */
const TOUR_FEES = { dukkan: 3, own: 2.5 } as const;

/** The facts a real store's order would have (the tour keeps no history; facts are never kept in his browser's copy): a
    delivered store order became a sale (and went out) the day it was delivered, as a real cash order does, so the tour's
    Wallet, Reports and files date it alike; and its free delivery over 25 (demoData.ts: the older automatic offer) is a
    fee he paid the courier: exact with Bastah Ship, an estimate with his own courier. */
export function tourFacts(o: CountedOrder): WithFacts {
  const out: OrderFacts = {};
  if (o.status === "delivered" && o.doneAt) {
    out.soldAt = o.doneAt;
    out.moves = [];
    out.sentAt = o.doneAt;
  }
  const way = o.shipBy === "own" ? "own" : "dukkan";
  if (o.shipNames?.includes(FREE_DELIVERY_OFFER) && !o.delivery) out.waived = { fee: TOUR_FEES[way], exact: way === "dukkan" };
  return Object.keys(out).length ? { facts: out } : {};
}

/** The server's answer, checked like the orders read from storage (cleanOrder). Every one is a store order (channel 1). */
export function serverRows(list: unknown): StoreOrderRow[] {
  if (!Array.isArray(list)) return [];
  const out: StoreOrderRow[] = [];
  for (const x of list) {
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>;
    const o = cleanOrder(r);
    if (o && typeof r.serverId === "string" && /^\d+$/.test(r.serverId)) out.push({ ...o, channel: 1, serverId: r.serverId, store: true, payment: r.payment === "unpaid" ? "unpaid" : r.payment === "paid" && (o.pay === "card" || o.pay === "cliq") ? "paid" : "test", ...shipOf(r.ship), ...speedNameOf(r.speedName), ...commissionPartsOf(r), ...factsPart(r.facts) });
  }
  return out;
}

/* The most pages of store orders the pages read (components/orderCut.ts: 30 of the server's 10,000, 300,000 orders):
   past it the oldest are not read, and every page and file built from them says so (`cutBefore`, cutNote), never a
   silent cut (R26, R32) */
export { STORE_ORDERS_PAGES } from "./orderCut";

/** Every store order of the signed-in merchant, newest first, page by page (GET /api/orders?all=1, then &before=<next>
    until "next" is null). `cutBefore`: when STORE_ORDERS_PAGES pages were read and there are more, the time the oldest
    order read was placed (an older order was not read: neither it nor its later sale, refund or commission is in any
    figure, components/orderCut.ts cutNote), else null. Throws when the server can't be reached,
    says no, or a page takes longer than 30 s. */
export async function fetchStoreOrders(signal: AbortSignal, get: typeof fetch = fetch): Promise<{ rows: StoreOrderRow[]; hand: Map<number, OrderFacts>; cutBefore: number | null }> {
  const rows: StoreOrderRow[] = [];
  let hand = new Map<number, OrderFacts>();
  let before: string | null = null;
  for (let page = 0; page < STORE_ORDERS_PAGES; page++) {
    const r = await get(`/api/orders?all=1${before ? `&before=${before}` : ""}`, { credentials: "same-origin", cache: "no-store", signal: timeoutSignal(30_000, signal) });
    if (!r.ok) throw new Error(`orders ${r.status}`);
    const j = (await r.json()) as { orders?: unknown; handFacts?: unknown; next?: unknown };
    /* one by one: a 10,000-order page spread into push() would pass every row as an argument */
    for (const o of serverRows(j.orders)) rows.push(o);
    if (page === 0) hand = handFactsOf(j.handFacts);
    before = typeof j.next === "string" && /^\d+$/.test(j.next) ? j.next : null;
    if (!before) return { rows, hand, cutBefore: null };
  }
  /* more than the pages read: the orders placed before the oldest one read are missing, with whatever happened to them later */
  let oldest = Infinity;
  for (const o of rows) if (o.created > 0 && o.created < oldest) oldest = o.created;
  return { rows, hand, cutBefore: Number.isFinite(oldest) ? oldest : null };
}

function readLocal(): { orders: CountedOrder[]; products: Product[] } {
  try {
    return { orders: parseList(localStorage.getItem("seen-orders"), cleanOrder), products: parseList(localStorage.getItem("seen-products"), cleanProduct) };
  } catch {
    /* storage blocked: nothing to count */
    return { orders: [], products: [] };
  }
}

export type StoreOrders = {
  /** His browser's orders and the store's orders together */
  orders: StoreOrderRow[];
  products: Product[];
  /** "loading" until the first answer (the server's, for a signed-in store), "failed" when that first answer did not
      come (a later check that fails keeps the numbers it has: "ready") */
  state: "loading" | "ready" | "failed";
  /** When the numbers were last read */
  at: Date | null;
  /** Not every store order could be read (more than STORE_ORDERS_PAGES pages): the time the oldest one read was placed;
      the orders placed before it, and their later sales, refunds and commission, are in no figure, so every page and
      file built from these orders says so whatever its period (components/orderCut.ts cutNote); null when every order
      was read */
  cutBefore: number | null;
  /** Reads both again (a refresh button, "Try again"); resolves once the answer is in */
  reload: () => Promise<void>;
};

/** The orders and products a real store's numbers come from: read when the page opens, every minute while it is in
    view, when he comes back to the tab, and when another tab changes them. Does nothing in the platform tour (its pages
    show their made-up numbers). */
export function useStoreOrders(): StoreOrders {
  const [local, setLocal] = useState<{ orders: CountedOrder[]; products: Product[] }>({ orders: [], products: [] });
  const [server, setServer] = useState<StoreOrderRow[]>([]);
  const [handFacts, setHandFacts] = useState<Map<number, OrderFacts>>(() => new Map());
  const [state, setState] = useState<StoreOrders["state"]>("loading");
  const [at, setAt] = useState<Date | null>(null);
  const [cutBefore, setCutBefore] = useState<number | null>(null);
  /* the check on its way: one at a time, aborted when the page closes or a reload starts a new one */
  const live = useRef<AbortController | null>(null);
  const loaded = useRef(false);

  const load = useCallback(async (fresh: boolean) => {
    setLocal(readLocal());
    /* the platform tour counts its made-up store's orders (kept in this browser), never the server's */
    if (demoActive() || !serverMode()) {
      loaded.current = true;
      setState("ready");
      setAt(new Date());
      return;
    }
    if (live.current && !fresh) return;
    live.current?.abort();
    const req = new AbortController();
    live.current = req;
    try {
      const got = await fetchStoreOrders(req.signal);
      if (live.current !== req) return;
      setServer(got.rows);
      setHandFacts(got.hand);
      setCutBefore(got.cutBefore);
      loaded.current = true;
      setState("ready");
      setAt(new Date());
    } catch {
      /* offline, refused or aborted: the numbers keep what they have; with none yet, the page offers "Try again" */
      if (live.current === req && !loaded.current) setState("failed");
    } finally {
      if (live.current === req) live.current = null;
    }
  }, []);

  useEffect(() => {
    void load(false);
    /* the tour's orders never change behind its back: one read is enough */
    if (demoActive()) return;
    const inView = () => document.visibilityState === "visible" && void load(false);
    const timer = window.setInterval(inView, 60_000);
    document.addEventListener("visibilitychange", inView);
    /* an order or product changed in another tab (a new order from his store preview, a cost price added) */
    let later = 0;
    const onStorage = (e: StorageEvent) => {
      if (!storageEventIs(e, "seen-orders", "seen-products")) return;
      setLocal(readLocal());
      /* an order he keeps himself changed elsewhere: its facts (the server's, from its status history) are read again
         once that tab has had time to save it; until then the numbers count what it is now (storeNumbers.ts saleEntries) */
      if (storageEventIs(e, "seen-orders")) {
        window.clearTimeout(later);
        later = window.setTimeout(() => void load(true), 3_000);
      }
    };
    /* this tab's change of his orders reached the server: read their facts again at once (finding: a hand order moved
       past "New" was in no figure while its facts were behind) */
    const onSaved = (e: Event) => {
      const keys = (e as CustomEvent<string[]>).detail;
      if (Array.isArray(keys) && keys.includes("seen-orders")) void load(true);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SAVES_CONFIRMED, onSaved);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(later);
      document.removeEventListener("visibilitychange", inView);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SAVES_CONFIRMED, onSaved);
      live.current?.abort();
      live.current = null;
    };
  }, [load]);

  const reload = useCallback(async () => {
    if (!loaded.current) setState("loading");
    await load(true);
  }, [load]);

  const orders = useMemo<StoreOrderRow[]>(() => [...localRows(local.orders, handFacts, demoActive()), ...server], [local.orders, handFacts, server]);
  return { orders, products: local.products, state, at, reload, cutBefore };
}
