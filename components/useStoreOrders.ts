"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { demoActive, storageEventIs } from "./demoSandbox";
import { serverMode } from "./notifications";
import { SAVES_CONFIRMED } from "./serverSync";
import { cleanOrder, cleanProduct, parseList, type Product } from "./records";
import type { CountedOrder } from "./storeNumbers";
import { timeoutSignal } from "./timeoutSignal";
import type { OrderFacts } from "./orderFacts";
import { STORE_ORDERS_PAGES } from "./orderCut";
import { allBackOf, markHandRefunded } from "./handRefunds";

export { handFactsOf, localRows, serverRows, tourFacts, withHandFacts, type Ship, type StoreOrderRow } from "./storeOrderRows";
import { handFactsOf, localRows, serverRows, type StoreOrderRow } from "./storeOrderRows";
import { readTourMoves } from "./tourMoves";

/* The most pages of store orders the pages read (components/orderCut.ts: 30 of the server's 10,000, 300,000 orders):
   past it the oldest are not read, and every page and file built from them says so (`cutBefore`, cutNote), never a
   silent cut (R26, R32) */
export { STORE_ORDERS_PAGES } from "./orderCut";

/** Every store order of the signed-in merchant, newest first, page by page (GET /api/orders?all=1, then &before=<next>
    until "next" is null). `cutBefore`: when STORE_ORDERS_PAGES pages were read and there are more, the time the oldest
    order read was placed (an older order was not read: neither it nor its later sale or refund is in any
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
      the orders placed before it, and their later sales and refunds, are in no figure, so every page and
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
      /* an order he added himself that a return refunded, its answer lost on the way: counted as refunded from now */
      if (markHandRefunded(allBackOf(got.hand))) setLocal(readLocal());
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

  /* the tour's orders dated by the status changes made in it (its status log, read with the orders it changed) */
  const orders = useMemo<StoreOrderRow[]>(() => [...localRows(local.orders, handFacts, demoActive(), demoActive() ? readTourMoves() : []), ...server], [local.orders, handFacts, server]);
  return { orders, products: local.products, state, at, reload, cutBefore };
}
