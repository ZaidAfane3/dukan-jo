"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { countNum } from "./arCount";
import { brandName, dateLocale } from "./content";
import { DashboardBar } from "./DashboardBar";
import { BOARD_STAGES, archiveNote, INVOICE_KEY, STATUS_KEYS, boardCopy, ordersCopy, type Stage, type StatusKey, orderStatusName } from "./ordersContent";
import { usePrefs } from "./Prefs";
import { cleanInvoice, cleanOrder, cleanProduct, countCouponUse, orderMatches, parseList, type Order, type OrderItem } from "./records";
import { handOrderTax, taxNumberAtSale, taxRegistered } from "./reportFacts";
import { countDiscountUses, LEGACY_FD_ID } from "./discounts";
import { maskEmail } from "./safeEmail";
import { holdsStockAfter, ownCities, stockNotBack, stockTaken, takeStock } from "./safeOrder";
import { nextOrderNumber } from "./orderNumbers";
import { OrderReturnOpen } from "./OrderReturnOpen";
import { returnsCopy } from "./returnsContent";
import { publicSettings, refreshPublicSettings, usePublicSettings, useSettingsHeard } from "./platformPublic";
import { loadSetup } from "./setup";
import { RequiredMark } from "./Required";
import { DELETE_REASON, afterDeleteCheck, cleanDeleteReason, deleteReasonOk, everSale, handFactsNow, logDeletion, unlogDeletion } from "./orderDeletions";
import type { OrderFacts } from "./orderFacts";
import { allBackOf, markHandRefunded } from "./handRefunds";
import { serverMode } from "./notifications";
import { useLeaveGuard } from "./leaveGuard";
import { onlineRev, pullOnlineKeys, SAVES_CONFIRMED, noRoomFor } from "./serverSync";
import { dropUndos, listUndo, offerUndo } from "./undo";
import { serverRows, type StoreOrderRow } from "./useStoreOrders";
import { listStep } from "./storeOrderRows";
import { changeLog, countMove, gone, moveHolds, placeMoved, restart, settle, upsert } from "./orderRows";
import { STEP_OF_STATUS, noticeWay } from "./orderNoticeRules";
import { timeoutSignal } from "./timeoutSignal";
import type { Lang } from "./content";
import { usePageTitle } from "./pageTitle";
import { JORDAN_TZ } from "./jordanTime";
import { Skeleton } from "./Skeleton";
import { SpeedBadge } from "./ShipSpeed";
import { EmptyState } from "./dash/EmptyState";
import { OrderInvoice } from "./InvoiceSheet";
import { merchantMoney } from "./moneyText";
import { ArchiveTime } from "./ArchiveTime";
import { useOrderFilter } from "./OrderFilter";
import { archivedAtOnce, archiveInBatches, inArchive, type ArchiveSetting } from "./orderArchive";
import { ConfirmMove, IC, ManualOrderPanel, OrderCard, OrderPanel, PayMark, StagePill, Toasts, TwoTone, canMove, dialOf, keyOf, nextStage, placeOf, useToasts, type ConfirmAsk, type ManualOrder } from "./OrderBoard";
import { PayReceived, orderNow, sendPaid } from "./OrderPaid";
import { itemsText, shortText, undoShortText, stockLines, sumLines, type StockLine } from "./orderStock";
import { dismissToast, toast as showToast } from "./dash/Toast";
import "./orders.css";
import { demoActive, storageEventIs, useDemo } from "./demoSandbox";
import { dropTourMove, noteTourMove } from "./tourMoves";
import { tourReturnHold } from "./tourReturns";
import { createPortal } from "react-dom";
import { OrderMessageDialog } from "./CustomerMail";


/* Kept in this browser so orders are still there when he comes back. */
const KEY = "seen-orders";
/* the corner note about pieces that could not go back to stock (one at a time) */
const NOT_BACK = "orders-not-back";
const field =
  "w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
/* the undo note at the bottom (UndoToast.tsx); {status} is the status's name as the page shows it */
const undoWords: Record<Lang, { added: (n: number) => string; deleted: (n: number) => string; status: (n: number, st: string) => string }> = {
  en: {
    added: (n) => `Order #${n} added`,
    deleted: (n) => `Order #${n} deleted`,
    status: (n, st) => `Order #${n} marked “${st}”`,
  },
  ar: {
    added: (n) => `أُضيف الطلب #${n}`,
    deleted: (n) => `حُذف الطلب #${n}`,
    status: (n, st) => `صارت حالة الطلب #${n}: «${st}»`,
  },
};
/* An order on the list: one kept in this browser (added by hand, or from his own store preview), or one a customer
   placed on his public store, kept on the server (serverId: its id there; payment "test": no payment is taken yet).
   Both look the same; a store order says how it is paid (OrderBoard.tsx payLine) and the server's status changes go
   there. The server's answer is checked like the orders read from storage (serverRows, shared with the home page and
   Reports). */
type Row = StoreOrderRow;
const contactBtn =
  "inline-flex items-center rounded-lg border border-fg/20 px-3 py-1 text-xs font-semibold text-fg transition hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40";

/* What is saved is checked again when it is read: storage can hold old, broken or hand-changed orders */
function loadOrders(): Order[] {
  try {
    return parseList(localStorage.getItem(KEY), cleanOrder);
  } catch {
    return [];
  }
}

/* the products and coupons as saved in this browser, every part kept as it is */
function savedList(key: string): unknown[] | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** An order from his own store preview takes its products out of the stock saved in this browser by the same rule as
    the server's store orders (safeOrder holdsStockAfter): a cash order once he confirms it, never when it is placed
    (storefront/Cart.tsx saveOrder; older preview orders took it then, `held` left out). Taking it (`take` true) is
    refused ("short") when a product still in the store no longer has enough; giving it back (`take` false: cancelled,
    refunded, or a cash order moved back to New) gives exactly what each line took. `dry`: only says whether it can.
    Gives the order's lines as they are after it (each with what it took this time) and the pieces that could not go
    back (their size no longer exists). */
function moveLocalStock(order: Order, take: boolean, dry = false): { ok: true; items?: OrderItem[]; notBack: StockLine[] } | { ok: false; short: StockLine[] } {
  /* this browser has no room for the orders list, so the order is not kept (serverSync.ts noRoomFor): its stock stays */
  if (localStorage.getItem(KEY) === null && noRoomFor(KEY)) return { ok: true, notBack: [] };
  const items = order.items ?? [];
  /* a line with no colour keeps what each colour gave (stockTaken), so a cancel gives each colour back its own */
  const lines = items.flatMap((it, at) => (it.id !== undefined ? [{ at, id: it.id, name: it.name, qty: it.qty, took: it.took ?? it.qty, ...(it.size ? { size: it.size } : {}), ...(it.colour ? { colour: it.colour } : {}), ...(!it.colour && it.tookColours ? { tookColours: it.tookColours } : {}) }] : []));
  const told = (it: StockLine): StockLine => ({ name: it.name, qty: it.qty, ...(it.gone ? { gone: true } : {}), ...(it.size ? { size: it.size } : {}), ...(it.colour ? { colour: { ar: it.colour.ar, en: it.colour.en } } : {}) });
  const products = savedList("seen-products");
  let next: OrderItem[] | undefined;
  let notBack: StockLine[] = [];
  try {
    if (products && lines.length) {
      if (take) {
        /* a new take records anew what each colour gives (none kept from an earlier take). While Diwan has colours off,
           a product in colours is left alone (took 0): the server keeps its colours' stock as it is then
           (server/productColours.ts), so a take here would never reach it, and a later cancel would give back pieces
           never taken */
        const coloursOff = publicSettings().product_colours?.on === false;
        const inColours = (id: unknown) => products.some((x) => { const o = x as { id?: unknown; colours?: unknown }; return o?.id === id && Array.isArray(o.colours) && o.colours.length > 0; });
        const t = stockTaken(products, lines.map(({ tookColours: _was, ...it }) => (coloursOff && inColours(it.id) ? { ...it, qty: 0 } : it)));
        if (t.short.length) return { ok: false, short: t.short.map(told) };
        if (dry) return { ok: true, notBack };
        localStorage.setItem("seen-products", JSON.stringify(takeStock(products, t.lines.map((it) => ({ ...it, qty: it.took })))));
        next = items.map((it, at) => {
          const x = t.lines.find((l) => l.at === at);
          if (!x) return it;
          const { tookColours: _was, ...line } = it;
          return { ...line, took: x.took, ...(x.tookColours ? { tookColours: x.tookColours } : {}) };
        });
      } else {
        if (dry) return { ok: true, notBack };
        notBack = stockNotBack(products, lines).map((it) => told({ ...it, qty: it.took }));
        localStorage.setItem("seen-products", JSON.stringify(takeStock(products, lines.map((it) => ({ ...it, qty: -it.took })))));
      }
    }
  } catch {
    /* storage full or blocked: the status still changes */
  }
  if (dry) return { ok: true, notBack };
  return { ok: true, items: next, notBack };
}

/** Whether an Undo can take the stock again, or the words that say why not */
const undoStock = (m: ReturnType<typeof moveLocalStock>): true | ((l: Lang) => string) => m.ok || ((l) => undoShortText(m.short, l));

/** An order from his own store preview counted its coupon's use when it was placed: cancelling or refunding it gives
    that back (`by` -1), bringing it back counts it again (1) */
function moveLocalCoupon(order: Order, by: 1 | -1) {
  try {
    /* an order kept with its discounts (the Discounts page): each one's use, by its id; an older one: its coupon code */
    const ids = order.discounts?.filter((x) => x !== LEGACY_FD_ID);
    const coupons = (ids ? ids.length : order.coupon) ? savedList("seen-coupons") : null;
    if (coupons) localStorage.setItem("seen-coupons", JSON.stringify(ids ? countDiscountUses(coupons, ids, { by }) : countCouponUse(coupons, order.coupon?.code ?? "", { by })));
  } catch {
    /* storage full or blocked: the status still changes */
  }
}

/** Whether an order from his own store preview holds its stock now (one he added by hand never took any) */
const localHeld = (x: Order) => x.channel === 1 && x.held !== false && x.status !== "cancelled" && x.status !== "refunded";

/* ?open=<number> in the address (a notification, the search or the home page link here): read every time it changes,
   also while the page is already open, and then taken out of the address, so the same link opens it again later and a
   reload doesn't. Its own Suspense, so only this reads the address on the client. */
function OpenFromAddress({ onOpen }: { onOpen: (id: number) => void }) {
  const sp = useSearchParams();
  const v = sp?.get("open") ?? null;
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (v === null) return;
    const id = Number(v);
    if (Number.isSafeInteger(id) && id > 0) onOpen(id);
    const rest = new URLSearchParams(sp?.toString() ?? "");
    rest.delete("open");
    router.replace(`${path}${rest.size ? `?${rest}` : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return null;
}

export function Orders() {
  const { lang } = usePrefs();
  const o = ordersCopy[lang];
  const b = boardCopy[lang];
  const locale = dateLocale(lang);
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [ready, setReady] = useState(false);
  /* the board (four stages) or the table; the table's chip: every order, one status, or the archived ones */
  const [layout, setLayout] = useState<"board" | "table">("board");
  const [chip, setChip] = useState<StatusKey | "all" | "arch">("all");
  /* the status the server is asked for (the table's chip; the board shows every stage) */
  const filter: StatusKey | "all" = layout === "table" && chip !== "arch" ? chip : "all";
  /* the board has no search box (the mock-up's); the server's search stays for ?open= and the status chips */
  const query = "";
  /* the order whose panel is open (its keyOf), null: none */
  const [selected, setSelected] = useState<string | null>(null);
  /* selection mode: «تحديد», or Ctrl/⌘+click on an order; the orders picked (their keyOf) */
  const [selMode, setSelMode] = useState(false);
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  /* the confirm box every move asks first */
  const [ask, setAsk] = useState<ConfirmAsk | null>(null);
  /* the card being dragged, and the column (or "arch": the archive box) it is over */
  const [drag, setDrag] = useState<Row | null>(null);
  const [over, setOver] = useState<string | null>(null);
  /* a column (or the archive box) that refused a drop shakes once; the archive box "gulps" an order it takes */
  const [shake, setShake] = useState<{ at: string; n: number } | null>(null);
  const [gulp, setGulp] = useState(0);
  const [toasts, toast] = useToasts();
  /* the store's archive (GET /api/orders: Diwan's switch and the time he chose); before it came, Diwan's own */
  const [archive, setArchive] = useState<ArchiveSetting | null>(null);
  /* how many of his store orders are in the archive (the server's count, GET /api/orders?view=board: `archived`), so a
     store whose orders are all archived keeps its board, its archive box and chips instead of "No orders yet" */
  const [serverArchived, setServerArchived] = useState(0);
  /* the table's «المؤرشفة» and its Cancelled / Refunded chips: his archived store orders (GET /api/orders?view=archive,
     with &status= for a closed chip), fetched when one is picked, a page at a time: which list they are (`key`), the rows
     loaded and where the next older page starts (null: none); and its "Load more" request (one at a time) */
  const [arch, setArch] = useState<{ key: string; rows: Row[]; next: string | null } | null>(null);
  const [archMore, setArchMore] = useState<"idle" | "busy" | "failed">("idle");
  /* «طباعة الفواتير»: the selected orders' invoices, opened one after another */
  const [printQueue, setPrintQueue] = useState<Row[]>([]);
  const boardRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  /* the orders customers placed on his public store (never in the tour), and whether a status change of one failed */
  const [serverOrders, setServerOrders] = useState<Row[]>([]);
  /* the first list from the server: on its way, in (even an empty one), or it did not come (shown with "Try again").
     Once a list is in, a later check that fails keeps it ("ready"). */
  const [serverState, setServerState] = useState<"loading" | "ready" | "failed">("loading");
  const serverReady = serverState !== "loading";
  /* "Try again" after the first list did not come: set by the effect that loads the store orders */
  const retryServer = useRef<() => void>(() => {});
  /* the same without the loading screen: the board follows a new archive time */
  const refreshServer = useRef<() => void>(() => {});
  /* the "Load more" request on its way (one at a time, aborted when the page closes or the list starts again) */
  const moreReq = useRef<AbortController | null>(null);
  /* a page at a time: how many store orders there are, where the next older page starts (null: none), and the
     "Load more" button's state */
  const [serverTotal, setServerTotal] = useState(0);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  /* which button asked last (an empty column's own, or null: the one under the list), and where each stage's older
     pages go on, for a column that asked for its own orders */
  const [moreOf, setMoreOf] = useState<Stage | null>(null);
  const [stageNext, setStageNext] = useState<Partial<Record<Stage, string>>>({});
  /* while a status or a search is picked and not every store order is loaded, the server's pages of only those orders
     (GET /api/orders?status=&q=): which status and search they are for (`key`, see viewKey), where their next older
     page starts (null: none) and how many there are in all. "Load more" and the count under the list follow them then,
     not every order (testing PERF-013) */
  /* goes up each time the list starts again: the server's pages of a status, a search or the archive are read again */
  const [listTurn, setListTurn] = useState(0);
  const [found, setFound] = useState<{ key: string; next: string | null; total: number } | null>(null);
  /* what the last status change of an order left to say (it failed, was refused, or some stock could not go back), kept
     with that order (its keyOf) and shown only on it */
  const [notice, setNotice] = useState<{ key: string; text: string; warn?: boolean } | null>(null);
  /* how many store orders the shop has in each status, all of them and not only the pages loaded (GET /api/orders) */
  const [serverCounts, setServerCounts] = useState<Record<StatusKey, number> | null>(null);
  const all = useMemo<Row[]>(() => [...orders, ...serverOrders], [orders, serverOrders]);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /* the facts of the orders he keeps himself, from their status history on the server (GET /api/orders?hand=1): one that
     was ever a sale can't be deleted (R31, orderDeleteRule.ts everSale). null while being read, "failed" when the read
     did not come; outside a signed-in store (the tour) no history is kept: an empty map, each order goes by what it is */
  const [handFacts, setHandFacts] = useState<Map<number, OrderFacts> | "failed" | null>(null);
  /* why the order is deleted: required, and sent to Bastah with the deletion */
  const [reason, setReason] = useState("");
  /* the order's history could not be read again when he pressed «حذف»: the dialog stays open with his reason and says so */
  const [deleteFailed, setDeleteFailed] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  /* one deletion per dialog, even on a double click */
  const deleting = useRef(false);
  /* the delete dialog's opening: a new number each time it opens or closes, so a history read on its way when he
     closed it (or opened it again) deletes nothing (orderDeleteRule.ts afterDeleteCheck) */
  const deleteTurn = useRef(0);
  /* «حذف» pressed and the order's history being read again: the dialog's buttons wait, and it says so */
  const [deleteChecking, setDeleteChecking] = useState(false);
  /* «راسل العميل»: the order (its keyOf) whose message form is open (components/CustomerMail.tsx) */
  const [mailing, setMailing] = useState<string | null>(null);
  const tour = useDemo();
  /* the order's A4 invoice open in front of the page (components/InvoiceSheet.tsx OrderInvoice) */
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  const platform = usePublicSettings();
  /* the server answered with Bastah's settings since this page opened (a hand order's tax rates wait for it: R33) */
  const settingsHeard = useSettingsHeard();
  /* the archive's rule: Diwan's switch and the store's time (the server's answer; in the tour, Diwan's default) */
  const setting: ArchiveSetting = archive ?? platform.order_archive;
  /* an order is on the board until it is in the archive: a store order's place the server worked out, one kept in this
     browser by the same rule (components/orderArchive.ts) */
  const onBoard = (x: Row) => (x.serverId ? !(setting.on && x.archived) : !inArchive(x, setting));

  usePageTitle(`${brandName(lang)} | ${o.title}`);

  /* the orders kept in this browser as they are now, for an undo (it checks nothing changed since) */
  const ordersNow = useRef<Order[]>([]);
  useEffect(() => {
    ordersNow.current = orders;
  }, [orders]);
  /* the store orders as they are now: an undo of a status sends the old one back only while the order still has the new one */
  const serverNow = useRef<Row[]>([]);
  useEffect(() => {
    serverNow.current = serverOrders;
  }, [serverOrders]);
  /* the store orders changed here, so a list read before a change never puts the old status or payment back (orderRows.ts) */
  const [changes] = useState(changeLog);
  /* one move of an order at a time (a double click on «نقل إلى: X» would move it two stages) */
  const [holds] = useState(moveHolds);
  /* only this page can put its orders back: its undos go when it closes */
  useEffect(() => () => dropUndos("orders"), []);
  /** A change to the orders kept in this browser, saved like any edit (below), with an Undo at the bottom that puts back
      exactly the orders it changed, unless one of them changed again since */
  /* `afterUndo`: runs after an undo was tried, whether or not it put the orders back (a deletion takes its record back) */
  /* `guard`: checked before the undo puts anything back (words: why it can't, nothing changes) */
  /* `noUndo`: saved with no Undo (a move the confirm box asked about first, a manual order the mock-up confirms with its
     own toast) */
  const change = (next: Order[], label: (l: Lang) => string, afterUndo?: (undone: boolean) => void, guard?: () => true | ((l: Lang) => string), noUndo = false) => {
    const before = ordersNow.current;
    ordersNow.current = next;
    setOrders(next);
    if (noUndo) return;
    const back = listUndo({
      before,
      after: next,
      key: (x: Order) => x.id,
      now: () => ordersNow.current,
      put: (list: Order[]) => {
        ordersNow.current = list;
        setOrders(list);
      },
    });
    offerUndo({
      scope: "orders",
      label,
      undo: () => {
        const why = guard?.();
        if (why && why !== true) return { why };
        const ok = back();
        afterUndo?.(ok);
        return ok;
      },
    });
  };

  /* the list as read from storage: not saved back (only a change he makes is), so opening the page on a device with an
     older copy never sends that copy over a newer one */
  const loadedList = useRef<Order[] | null>(null);
  useEffect(() => {
    const read = () => {
      const list = loadOrders();
      loadedList.current = list;
      setOrders(list);
    };
    read();
    setReady(true);
    /* A new order from the store, or a change in another tab: take that list, so this tab never writes back an old one */
    const onStorage = (e: StorageEvent) => storageEventIs(e, KEY) && read();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /* the facts as they come: an order of his that a return refunded, its answer lost on the way, is put right first */
  const heardFacts = (f: Map<number, OrderFacts>) => {
    if (markHandRefunded(allBackOf(f))) {
      const list = loadOrders();
      loadedList.current = list;
      ordersNow.current = list;
      setOrders(list);
    }
    setHandFacts(f);
  };
  /* his own orders' facts: read when the page opens and again each time a change of his orders reached the server (it
     may have made one a sale) */
  useEffect(() => {
    if (!serverMode()) {
      setHandFacts(new Map());
      return;
    }
    let stop = false;
    const read = () => void handFactsNow().then((f) => !stop && (f ? heardFacts(f) : setHandFacts((was) => (was instanceof Map ? was : "failed"))));
    read();
    const onSaved = (e: Event) => {
      const keys = (e as CustomEvent<string[]>).detail;
      if (Array.isArray(keys) && keys.includes(KEY)) read();
    };
    window.addEventListener(SAVES_CONFIRMED, onSaved);
    return () => {
      stop = true;
      window.removeEventListener(SAVES_CONFIRMED, onSaved);
    };
  }, []);
  /* the read did not come: tried again when he opens an order */
  useEffect(() => {
    if (selected === null || handFacts !== "failed" || !serverMode()) return;
    let stop = false;
    void handFactsNow().then((f) => !stop && f && heardFacts(f));
    return () => {
      stop = true;
    };
  }, [selected, handFacts]);
  /** Why one of his own orders can't be deleted now, or null when it can (R31): "sold" it was ever a sale (counted in
      his sales for good: he cancels it instead); "checking" / "failed" its history is not read yet / could not be read. */
  const deleteBlock = (row: Order, facts: Map<number, OrderFacts> | "failed" | null = handFacts): "sold" | "checking" | "failed" | null => {
    const known = facts instanceof Map ? facts.get(row.id) : undefined;
    if (everSale(known ? { ...row, facts: known } : row)) return "sold";
    return facts instanceof Map ? null : facts === null ? "checking" : "failed";
  };

  /* The orders from his public store: fetched when the page opens, every minute while it is in view and when he comes
     back to it. Signed in only, never in the tour (serverMode). */
  useEffect(() => {
    if (!serverMode()) {
      setServerState("ready");
      return;
    }
    let stop = false;
    /* the store orders this page already holds: a check finds where the new ones meet them. "loaded" is set once the
       first list came in, even an empty one: from then on every check goes back as far as it must */
    const known = new Set<string>();
    let loaded = false;
    /* the archive's rule the list was read with (Diwan's switch and his time) */
    let rule: string | null = null;
    /* the list starts again from these rows, "Load more" from `next`. A "Load more" on its way belongs to the list being
       replaced: it is stopped, its button ends loading. The orders of the status or search picked are asked for again. */
    const startOver = (rows: Row[], next: string | null, newer: (id: string | undefined) => boolean) => {
      known.clear();
      rows.forEach((x) => x.serverId && known.add(x.serverId));
      moreReq.current?.abort();
      moreReq.current = null;
      setMoreLoading(false);
      setMoreFailed(false);
      setServerOrders((list) => restart(list, rows, newer));
      setCursor(next);
      setStageNext({});
      setFound(null);
      setListTurn((n) => n + 1);
    };
    /* the check on its way, with its own AbortController: one at a time (the minute timer and coming back to the tab
       never pile requests up behind a slow server), aborted when the page closes or "Try again" starts a new one. An
       answer that is no longer the current check's is dropped, and only the current check ends the loading. */
    let live: AbortController | null = null;
    const load = async (fresh = false) => {
      if (live && !fresh) return;
      live?.abort();
      const req = new AbortController();
      live = req;
      const current = () => !stop && live === req;
      let ok = false;
      const began = changes.now();
      const newer = changes.since(began);
      try {
        /* only the orders on the board (the archive has its own page): GET /api/orders?view=board */
        let url = "/api/orders?view=board";
        let j: { orders?: unknown; rev?: unknown; next?: unknown; total?: unknown; counts?: unknown; archive?: unknown; archived?: unknown } = {};
        /* the newest page, then older pages until they reach the orders already here, so no order between them is
           missed even when more than a page arrived while the tab was hidden. After 20 pages (2,000 new orders) the
           list starts again from what was just read, and "Load more" goes on from there, so it never has a hole */
        const fetched: Row[] = [];
        /* the archive's rule changed since the list was read (here or on another device): orders came back to the board or
           left it anywhere in the list, so it starts again */
        let newRule = false;
        for (let page = 0; ; page++) {
          const r = await fetch(url, { credentials: "same-origin", cache: "no-store", signal: req.signal });
          if (!r.ok || !current()) return;
          const got = (await r.json()) as typeof j;
          if (!current()) return;
          if (page === 0) {
            j = got;
            /* the store's archive as the server has it (Diwan's switch, the time he chose) */
            const a = got.archive as { on?: unknown; hours?: unknown } | undefined;
            if (a && typeof a.on === "boolean" && typeof a.hours === "number") {
              setArchive({ on: a.on, hours: a.hours });
              newRule = rule !== null && rule !== `${a.on}:${a.hours}`;
              rule = `${a.on}:${a.hours}`;
            }
            /* (read before a change made here since: the counts that change left stay until the next check) */
            if (!changes.anySince(began) && typeof got.archived === "number") setServerArchived(got.archived);
            if (!changes.anySince(began) && got.counts && typeof got.counts === "object") setServerCounts(Object.fromEntries(STATUS_KEYS.map((k) => [k, Number((got.counts as Record<string, unknown>)[k]) || 0])) as Record<StatusKey, number>);
          }
          const rows = serverRows(got.orders);
          const first = !loaded;
          const meets = rows.some((x) => !!x.serverId && known.has(x.serverId));
          rows.forEach((x) => x.serverId && !newer(x.serverId) && known.add(x.serverId));
          fetched.push(...rows);
          const step = listStep({ first, meets, more: typeof got.next === "string", page, newRule });
          if (step === "over") {
            startOver(fetched, typeof got.next === "string" ? got.next : null, newer);
            break;
          }
          setServerOrders((list) => upsert(list, rows, newer));
          /* where the older pages start: taken from the first answer only (the pages loaded after go on from their own) */
          if (first) setCursor((c) => (c === undefined ? (typeof got.next === "string" ? got.next : null) : c));
          loaded = true;
          if (step === "done") {
            setServerOrders((list) => gone(list, fetched, typeof got.next === "string", newer));
            break;
          }
          url = `/api/orders?view=board&before=${encodeURIComponent(String(got.next))}`;
        }
        ok = true;
        if (!changes.anySince(began) && typeof j.total === "number") setServerTotal(j.total);
        /* those orders took stock on the server: this browser's copy of the products is brought up to date */
        const mine = onlineRev();
        if (typeof j.rev === "number" && (mine === null || j.rev > mine)) void pullOnlineKeys();
      } catch {
        /* offline or aborted: the list keeps what it has */
      } finally {
        const still = current();
        if (live === req) live = null;
        /* the loading always ends with the current check's answer: the list (or its empty state), or, when no list
           came in yet, the error with "Try again" */
        if (still) setServerState((s) => (ok || loaded ? "ready" : s === "ready" ? s : "failed"));
      }
    };
    retryServer.current = () => {
      setServerState("loading");
      void load(true);
    };
    refreshServer.current = () => void load(true);
    void load();
    const inView = () => document.visibilityState === "visible" && void load();
    const timer = setInterval(inView, 60_000);
    document.addEventListener("visibilitychange", inView);
    return () => {
      stop = true;
      live?.abort();
      live = null;
      retryServer.current = () => {};
      refreshServer.current = () => {};
      clearInterval(timer);
      document.removeEventListener("visibilitychange", inView);
    };
  }, [changes]);

  /* the page closes: a "Load more" on its way is stopped */
  useEffect(
    () => () => {
      moreReq.current?.abort();
      moreReq.current = null;
    },
    [],
  );

  /* A search result or a notification links here with ?open=ID (OpenFromAddress, also while the page is open): opened
     once both lists are in */
  const [wantOpen, setWantOpen] = useState<number | null>(null);
  useEffect(() => {
    if (!ready || !serverReady || wantOpen === null) return;
    const id = wantOpen;
    setWantOpen(null);
    const hit = serverOrders.find((x) => x.id === id) ?? orders.find((x) => x.id === id);
    if (hit) setSelected(keyOf(hit));
    /* a store order older than the pages loaded: asked for by its number */
    else if (id && serverMode()) {
      const newer = changes.since(changes.now());
      fetch(`/api/orders?number=${id}`, { credentials: "same-origin", cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { orders?: unknown } | null) => {
          const rows = serverRows(j?.orders);
          if (!rows.length) return;
          setServerOrders((list) => upsert(list, rows, newer));
          setSelected(keyOf(rows[0]));
        })
        .catch(() => {
          /* offline: the order is not opened */
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, serverReady, wantOpen]);

  useEffect(() => {
    if (!ready || orders === loadedList.current) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(orders));
    } catch {
      /* storage unavailable */
    }
  }, [orders, ready]);

  useEffect(() => {
    setConfirmDelete(false);
    setInvoiceOpen(false);
  }, [selected]);

  /* a reason he typed is not lost by a stray press (leaveGuard.ts) */
  const leaveDelete = useLeaveGuard(confirmDelete && reason.trim() !== "");
  const closeDelete = () => leaveDelete(() => setConfirmDelete(false));
  const closeDeleteNow = useRef(closeDelete);
  closeDeleteNow.current = closeDelete;
  useEffect(() => {
    setReason("");
    setDeleteFailed(false);
    setDeleteChecking(false);
    deleting.current = false;
    deleteTurn.current += 1;
    if (!confirmDelete) return;
    reasonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeDeleteNow.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirmDelete]);

  /* every order in each status: the ones kept in this browser, and all of his store orders as the server counted them
     (not only the pages loaded) */
  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUS_KEYS.map((k) => [k, 0])) as Record<StatusKey, number>;
    /* only the orders on the board: the server counts its own that way (GET /api/orders?view=board) */
    (serverCounts ? orders : all).filter(onBoard).forEach((x) => (c[x.status] += 1));
    if (serverCounts) STATUS_KEYS.forEach((k) => (c[k] += serverCounts[k]));
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, orders, serverCounts, setting.on, setting.hours]);

  /* a search or a status picked while not every store order is loaded: the server finds them among all of them, and
     they join the list (a moment after the last key press) */
  /* (the board's own: one archived since, or found by an archive status, is not counted among them) */
  const boardLoaded = serverOrders.filter(onBoard).length;
  const allLoaded = boardLoaded >= serverTotal && !cursor;
  /* the status and search picked now, as the server is asked for them (none: every order) */
  const viewQuery = (): URLSearchParams | null => {
    const q = query.trim().slice(0, 60);
    /* cancelled and refunded orders are in the archive (components/orderArchive.ts): their chip asks for all of them */
    const closed = filter !== "all" && archivedAtOnce(filter);
    return q || filter !== "all" ? new URLSearchParams({ ...(q ? { q } : {}), ...(filter !== "all" ? { status: filter } : {}), view: closed ? "all" : "board" }) : null;
  };
  const viewKey = viewQuery()?.toString() ?? "";
  /* the server's pages for the status and search picked now, once they came (see `found`) */
  const view = viewKey && !allLoaded && found?.key === viewKey ? found : null;
  useEffect(() => {
    const sp = viewQuery();
    if (!serverMode() || serverState !== "ready" || allLoaded || !sp) return;
    const key = sp.toString();
    const req = new AbortController();
    const t = window.setTimeout(() => {
      const newer = changes.since(changes.now());
      fetch(`/api/orders?${sp}`, { credentials: "same-origin", cache: "no-store", signal: req.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { orders?: unknown; next?: unknown; total?: unknown } | null) => {
          const rows = serverRows(j?.orders);
          if (rows.length) setServerOrders((list) => upsert(list, rows, newer));
          if (!j || typeof j.total !== "number") return;
          const total = j.total;
          const next = typeof j.next === "string" ? j.next : null;
          /* asked again for the same status and search (the list was all loaded meanwhile, or the server came back):
             the pages "Load more" already added stay, only the count is new */
          setFound((f) => (f && f.key === key ? { ...f, total } : { key, next, total }));
        })
        .catch(() => {
          /* offline: the search covers the orders loaded */
        });
    }, 350);
    return () => {
      window.clearTimeout(t);
      req.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filter, serverState, allLoaded, listTurn]);

  /* "Load more": the next older page of his store orders, added below. With a status or a search picked (and their
     pages from the server in: `view`), the next older page of those orders only, so each click adds orders the list
     shows (before, it went on with every order, and a click could add none of them: testing PERF-013) */
  /* (`stage`: only that stage's orders, for an empty column: its newest page when none of them is loaded; with a filter
     on, some are, and it goes on from `cursor`, or from its own last page when that is older) */
  const loadMore = (stage: Stage | null = null) => {
    const key = stage ? "" : (view?.key ?? "");
    const at = stage && stageNext[stage];
    const top = !!stage && !serverOrders.some((x) => x.status === stage && onBoard(x));
    const from = stage ? (at && cursor && Number(at) < Number(cursor) ? at : cursor) : view ? view.next : cursor;
    if (!from || moreReq.current) return;
    /* its own AbortController: an answer for a list that was replaced meanwhile (or after the page closed) is dropped */
    const req = new AbortController();
    moreReq.current = req;
    const current = () => moreReq.current === req;
    setMoreLoading(true);
    setMoreFailed(false);
    setMoreOf(stage);
    const sp = new URLSearchParams(key || "view=board");
    if (stage) sp.set("status", stage);
    if (!top) sp.set("before", from);
    const newer = changes.since(changes.now());
    fetch(`/api/orders?${sp}`, { credentials: "same-origin", cache: "no-store", signal: req.signal })
      .then(async (r) => {
        const j = (r.ok ? await r.json() : null) as { orders?: unknown; next?: unknown; total?: unknown } | null;
        if (!current()) return;
        if (!j || !Array.isArray(j.orders)) return setMoreFailed(true);
        setServerOrders((list) => upsert(list, serverRows(j.orders), newer));
        const next = typeof j.next === "string" ? j.next : null;
        /* the column's place only: the whole list's stays, its other orders in between are not loaded */
        if (stage) return setStageNext((s) => ({ ...s, [stage]: next ?? undefined }));
        /* the status or search may have changed meanwhile: its orders are added, but its place goes only with its own pages */
        if (key) return setFound((f) => (f && f.key === key ? { ...f, next } : f));
        if (typeof j.total === "number") setServerTotal(j.total);
        setCursor(next);
      })
      .catch(() => current() && setMoreFailed(true))
      .finally(() => {
        if (!current()) return;
        moreReq.current = null;
        setMoreLoading(false);
      });
  };
  /* the count under the list and its "Load more": every store order, or with a status or a search picked, those orders
     only ("Showing 100 of 399 orders: Delivered"), null until their count came (or once every order is loaded) */
  const pager = viewKey
    ? view && (() => {
        const closed = filter !== "all" && archivedAtOnce(filter);
        const n = serverOrders.filter((x) => (filter === "all" || x.status === filter) && (closed || onBoard(x)) && orderMatches(x, query)).length;
        const words = query.trim() || filter === "all" ? o.storeShownFound : o.storeShownStatus.replace("{status}", o.statuses[filter]);
        /* a status alone: the count of its tab (serverCounts, which every list check brings again), so an order moved
           by Bastah Ship, another tab or another device leaves it right too; with a search, the server's count of it.
           An order he just moved into this status counts too, so the total is never below what is shown */
        /* (the tab counts are the board's: cancelled and refunded, in the archive, take the server's count of them) */
        const counted = !query.trim() && filter !== "all" && !archivedAtOnce(filter) && serverCounts ? serverCounts[filter] : view.total;
        return { n, total: Math.max(counted, n), more: view.next, words };
      })()
    : { n: boardLoaded, total: Math.max(serverTotal, boardLoaded), more: cursor, words: o.storeShown };
  const dateOf =(t: number, time = false) => {
    const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: JORDAN_TZ }).format(new Date(t));
    if (!time) return day;
    /* Date and time side by side, without the word "at" that some languages add between them */
    return `${day} ${new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: JORDAN_TZ }).format(new Date(t))}`;
  };

  /* «إنشاء الطلب» in the manual order panel: a new order kept like the others he adds himself, numbered after every
     number in use (his store's orders too) and every number given before (orderNumbers.ts). It starts as «جديد». */
  const createManual = (m: ManualOrder) => {
    if (serverState !== "ready") return;
    const id = nextOrderNumber(all);
    change([{ id, ...m, status: "pending", channel: 0, created: Date.now() }, ...ordersNow.current], (l) => undoWords[l].added(id), undefined, undefined, true);
    setCreating(false);
    toast(`${b.created} #${id}`, `${m.customer} · ${merchantMoney(m.total)} ${lang === "ar" ? "د.أ" : "JOD"}`);
  };

  const statusLabel = (n: number, st: StatusKey) => (l: Lang) => undoWords[l].status(n, ordersCopy[l].statuses[st]);
  /* pieces that could not go back to stock: said in the order's open panel (`notice`), else in the corner, once for
     every order moved together. It stays longer than the other notes: the stock has to be put right by hand */
  const panelOf = useRef<string | null>(null);
  const sayNotBack = (lines: StockLine[], key?: string) => {
    if (!lines.length || (key && panelOf.current === key)) return;
    showToast({ key: NOT_BACK, tone: "warn", title: notBackText(lines), duration: 12_000, closable: true, closeLabel: b.close });
  };
  const notBackText = (lines: StockLine[]) => o.notBack.replace("{items}", itemsText(sumLines(lines), lang));
  /* each store order's latest status change: an older one that fails never puts its status back over a newer one */
  const changeSeq = useRef(new Map<string, number>());
  const off = (st: StatusKey) => st === "cancelled" || st === "refunded";
  /* gives why the order was not moved (his own orders: a return on it, not enough stock, or changed in another tab since
     `asked` was drawn), null when it was, "" when an earlier move of it is still held (orderRows.ts moveHolds: nothing
     done). A store order shows its new status at once, and the answer here is the server's (or that it was not reached):
     the caller says it in the corner, so each move gets one toast, true either way. `stuck` gets the pieces that could not
     go back to stock, for the caller to say too (sayNotBack). */
  const setOrderStatus = async (asked: Row, s: StatusKey, stuck: StockLine[] = []): Promise<string | null> => {
    /* one of his own as it is now: the confirm box may have waited while another tab moved or deleted it, and moving the
       old copy would take its stock twice (a store order's `from` is checked by the server) */
    const now: Row | undefined = asked.serverId ? asked : ordersNow.current.find((x) => x.id === asked.id);
    const row = now ?? asked;
    if (now?.status === asked.status && row.status === s) return null;
    const refuse = (text: string) => {
      setNotice({ key, text });
      return text;
    };
    const serverId = row.serverId;
    const was = row.status;
    const key = keyOf(row);
    if (holds.busy(key)) return "";
    if (!serverId) {
      if (!now || now.status !== asked.status) return refuse(o.statusChanged);
      const hold = demoActive() ? tourReturnHold(row, s) : null;
      if (hold) return refuse(hold === "returned" ? o.statusReturned : o.statusReturnOpen);
      /* an order from his own store preview: its stock is in this browser (moveLocalStock), taken once he confirms it and
         given back when he cancels it; its coupon's use goes with cancelling. One he added by hand took none. */
      const local = row.channel === 1;
      const heldNow = localHeld(row);
      const holdsNext = local && holdsStockAfter({ pay: row.pay }, heldNow, was, s);
      const stockGo = heldNow !== holdsNext;
      const couponGo = local && off(was) !== off(s);
      const m = stockGo ? moveLocalStock(row, holdsNext) : null;
      if (m && !m.ok) return refuse(shortText(m.short, lang));
      holds.take(key, false);
      setNotice(m?.notBack.length ? { key, text: notBackText(m.notBack), warn: true } : null);
      if (m) stuck.push(...m.notBack);
      if (couponGo) moveLocalCoupon(row, off(s) ? -1 : 1);
      /* the archive's marks go with any status change; delivered, it keeps when (the archive's time counts from it) */
      const { archived: _a, boardAt: _b, doneAt: _d, deletedWhy: _w, ...rest } = row;
      if (row.deletedWhy) unlogDeletion(row.id);
      const after: Order = { ...rest, status: s, ...(s === "delivered" ? { doneAt: Date.now() } : {}), ...(local ? { held: holdsNext } : {}), ...(m?.items ? { items: m.items } : {}) };
      /* the tour has no server history: its change is kept in its own status log (tourMoves.ts), so its reports date it
         as a real store's (a change after a month closed counts in the open month) */
      const logged = demoActive() ? noteTourMove({ id: row.id, from: was, to: s, at: Date.now(), ...(row.doneAt ? { doneAt: row.doneAt } : {}) }) : null;
      change(
        ordersNow.current.map((x) => (x.id === row.id ? after : x)),
        statusLabel(row.id, s),
        (undone) => {
          if (undone && logged) dropTourMove(logged);
          if (!undone || !local) return;
          if (couponGo) moveLocalCoupon(row, off(s) ? 1 : -1);
          if (!stockGo) return;
          /* the stock goes back the other way; taken again, each line keeps what it took this time */
          const back = moveLocalStock(after, heldNow);
          if (back.ok && back.items) {
            const next = ordersNow.current.map((x) => (x.id === row.id ? { ...x, items: back.items } : x));
            ordersNow.current = next;
            setOrders(next);
          }
        },
        /* an undo that would take the stock again only while there is enough */
        () => !stockGo || undoStock(moveLocalStock(after, heldNow, true)),
        /* asked first in the confirm box (or moved on from the panel or the selection bar): no Undo */
        true,
      );
      return null;
    }
    /* an order from his public store: shown at once, saved on the server, and put back if the server did not take it.
       `back`: putting it back, with the archive's marks it had (the row before the change), or the server's row whole
       (after a refusal), so an archived order whose move failed goes back into the archive instead of off every list */
    const put = (st: StatusKey, back?: { row: Row; whole?: boolean }) => {
      const listed = serverNow.current.find((x) => x.serverId === serverId);
      /* one opened from the archive's chips is not among the board's pages: it joins them when it comes back on the board */
      const was = listed ?? row;
      const from = was.status;
      /* a status change takes it off the archive (the server clears the marks too: storeOrders.ts archiveSet); cancelled
         or refunded, it goes into the archive at once (components/orderArchive.ts), as the server's next list says too */
      const closes = back ? setting.on && !!back.row.archived : setting.on && archivedAtOnce(st);
      const moved = (x: Row): Row =>
        x.serverId !== serverId
          ? x
          : back
            ? back.whole
              ? back.row
              : { ...x, status: st, statusAt: back.row.statusAt, archived: back.row.archived, boardAt: back.row.boardAt }
            : { ...x, status: st, ...(x.status !== st ? { statusAt: Date.now(), archived: closes ? Date.now() : undefined, boardAt: undefined } : {}) };
      const after = moved(was);
      serverNow.current = placeMoved(serverNow.current, after);
      setServerOrders((list) => placeMoved(list, moved(list.find((x) => x.serverId === serverId) ?? was)));
      /* the total is the board's too: an order that leaves it or comes back to it counts */
      const step = Number(onBoard(after)) - (listed ? Number(onBoard(listed)) : 0);
      if (step) setServerTotal((n) => Math.max(0, n + step));
      /* one opened from the table's archive lists (not in the board's pages) shows its new status there too */
      setArch((a) => a && { ...a, rows: a.rows.map(moved) });
      /* the counts follow at once (the next list brings the server's own) */
      /* (the counts are the board's: one in the archive, before or after, is not counted in its status) */
      setServerCounts((c) => c && countMove(c, { status: from, onBoard: !(setting.on && was.archived) }, { status: st, onBoard: !closes }));
      /* and so does the count of the status picked (the server's, fetched once): an order moved out of it no longer
         counts, one moved into it does, so "Showing 147 of 150" can't promise orders "Load more" will never bring */
      if (from !== st)
        setFound((f) => {
          if (!f) return f;
          const p = new URLSearchParams(f.key);
          const want = p.get("status");
          const q = p.get("q") ?? "";
          if (!want || (q && !orderMatches(was, q))) return f;
          return { ...f, total: Math.max(0, f.total + (st === want ? 1 : 0) - (from === want ? 1 : 0)) };
        });
    };
    /* the order as the server has it now, after a refusal: the page shows its real status */
    const reload = () => {
      const newer = changes.since(changes.now());
      return fetch(`/api/orders?number=${row.id}`, { credentials: "same-origin", cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { orders?: unknown } | null) => {
          const got = serverRows(j?.orders).find((x) => x.serverId === serverId);
          /* (moved again here meanwhile: that move decides) */
          if (got && !newer(serverId)) put(got.status, { row: got, whole: true });
        })
        .catch(() => {
          /* offline: the next list brings it */
        });
    };
    /* `moved`: the order took its stock or gave it back (confirming, cancelling...): the products are fetched again */
    type Sent = { ok: true; notBack: StockLine[]; moved: boolean } | { ok: false; why: "offline" | "changed" | "no-stock" | "returned" | "return-open" | "failed"; short?: StockLine[] };
    /* `from`: always the status the page showed, so the server changes it only while the order still has it (a change
       or an undo never overwrites a newer change made elsewhere) */
    const send = async (st: StatusKey, from: StatusKey): Promise<Sent> => {
      let r: Response;
      try {
        r = await fetch(`/api/orders/${serverId}`, { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: st, from }), signal: timeoutSignal(30_000) });
      } catch {
        return { ok: false, why: "offline" };
      }
      const j = (await r.json().catch(() => null)) as { result?: unknown; notBack?: unknown; short?: unknown; moved?: unknown } | null;
      if (r.ok) return { ok: true, notBack: stockLines(j?.notBack), moved: j?.moved === true };
      if (r.status === 409 && j?.result === "no-stock") return { ok: false, why: "no-stock", short: stockLines(j.short) };
      if (r.status === 409 && (j?.result === "changed" || j?.result === "returned" || j?.result === "return-open")) return { ok: false, why: j.result };
      return { ok: false, why: "failed" };
    };
    const refusal = (x: Extract<Sent, { ok: false }>) =>
      x.why === "no-stock" ? shortText(x.short ?? [], lang) : x.why === "changed" ? o.statusChanged : x.why === "returned" ? o.statusReturned : x.why === "return-open" ? o.statusReturnOpen : o.statusFailed;
    const seq = (changeSeq.current.get(serverId) ?? 0) + 1;
    changeSeq.current.set(serverId, seq);
    const latest = () => changeSeq.current.get(serverId) === seq;
    /* the order before the change, its archive's marks with it (put back if the server is not reached) */
    const before = serverNow.current.find((x) => x.serverId === serverId) ?? row;
    holds.take(key, true);
    changes.start([serverId]);
    put(s);
    setNotice(null);
    const r = await send(s, was);
    changes.end([serverId]);
    holds.answered(key, r.ok);
    if (!r.ok) {
      /* a newer change of this order is on its way: it decides what shows */
      if (!latest()) return "";
      setNotice({ key, text: refusal(r) });
      /* refused: the order as the server has it; not reached: the status it had */
      if (r.why === "offline") put(before.status, { row: before });
      else void reload();
      return refusal(r);
    }
    if (r.moved) void pullOnlineKeys();
    if (r.notBack.length) setNotice({ key, text: notBackText(r.notBack), warn: true });
    stuck.push(...r.notBack);
    /* asked first in the confirm box (the customer may be told by email of the new step), so not undone */
    return null;
  };
  /* "Payment received" on a card or CliQ order from his public store (canMarkPaid): the server marks it paid and takes
     its stock then (POST /api/orders/<id>/paid), or refuses when a product no longer has enough (nothing changes). Paid,
     it shows so, and the products are fetched again (the stock moved). Not undone from here: the stock it took goes back
     when he cancels or refunds the order. */
  const markPaid = async (row: Row) => {
    const serverId = row.serverId;
    if (!serverId) return;
    const key = keyOf(row);
    setNotice(null);
    changes.start([serverId]);
    const r = await sendPaid(serverId);
    changes.end([serverId]);
    const take = (to: (x: Row) => Row) => {
      const one = (x: Row): Row => (x.serverId === serverId ? to(x) : x);
      serverNow.current = serverNow.current.map(one);
      setServerOrders((list) => list.map(one));
      setArch((a) => a && { ...a, rows: a.rows.map(one) });
    };
    if (r.ok) {
      take((x) => ({ ...x, payment: "paid" }));
      if (r.moved) void pullOnlineKeys();
      return;
    }
    if (r.why === "no-stock") return setNotice({ key, text: shortText(r.short, lang) });
    if (r.why === "failed") return setNotice({ key, text: o.payFailed });
    /* changed elsewhere (cancelled meanwhile, or gone): the order as the server has it now */
    setNotice({ key, text: o.statusChanged });
    const newer = changes.since(changes.now());
    void orderNow(row).then((got) => got && !newer(serverId) && take(() => got));
  };
  /* Deleting needs a reason; the reason is kept with the deletion (orderDeletions.ts). The order leaves the board for the
     archive as a cancelled one with the reason on it (records.ts deletedWhy; owner, 23 Dec 2026), so it is never lost. An order that was ever a sale is
     never deleted (R31: deleteBlock, whatever button or path asked), nor one whose history could not be read. */
  const remove = (id: number, facts: Map<number, OrderFacts> | "failed" | null = handFacts) => {
    if (deleting.current || !deleteReasonOk(reason)) return;
    const was = ordersNow.current.find((x) => x.id === id);
    if (!was || deleteBlock(was, facts)) return setConfirmDelete(false);
    deleting.current = true;
    const why = cleanDeleteReason(reason);
    logDeletion(id, why);
    /* an order from his own store preview that still holds its stock (it took it and is not cancelled or refunded,
       which gave it back already) gives it back, once, the way a cancel does (moveLocalStock: the saved products, which
       go to the server like any change); one not cancelled or refunded gives its coupon's use back too */
    const row = ordersNow.current.find((x) => x.id === id);
    const held = !!row && localHeld(row);
    const couponOn = !!row && row.channel === 1 && !off(row.status);
    const m = held && row ? moveLocalStock(row, false) : null;
    if (couponOn && row) moveLocalCoupon(row, -1);
    /* (before the Undo note, which stays in front) */
    if (m?.ok) sayNotBack(m.notBack);
    const gone: Order | undefined = row && m?.ok && m.items ? { ...row, items: m.items } : row;
    const kept = (x: Order): Order => {
      const { boardAt: _b, doneAt: _d, ...rest } = gone ?? x;
      return { ...rest, status: off(x.status) ? x.status : "cancelled", archived: Date.now(), ...(x.channel === 1 ? { held: false } : {}), deletedWhy: why };
    };
    /* an Undo puts the order back and takes the deletion's record back with it. The record also goes when the undo had
       nothing to do because the order is in the list again anyway (another device's copy brought it back). An order
       that gave its stock back takes it again, so the undo waits while a product no longer has enough. */
    change(
      ordersNow.current.map((x) => (x.id === id ? kept(x) : x)),
      (l) => undoWords[l].deleted(id),
      (undone) => {
        if (undone) dismissToast(NOT_BACK);
        if (undone && couponOn && row) moveLocalCoupon(row, 1);
        if (undone && held && gone) {
          const back = moveLocalStock(gone, true);
          if (back.ok && back.items) {
            const next = ordersNow.current.map((x) => (x.id === id ? { ...x, items: back.items } : x));
            ordersNow.current = next;
            setOrders(next);
          }
        }
        if (ordersNow.current.some((x) => x.id === id && !x.deletedWhy)) unlogDeletion(id);
      },
      () => !held || !gone || undoStock(moveLocalStock(gone, true, true)),
    );
    setSelected(null);
    setConfirmDelete(false);
  };
  const reasonOk = deleteReasonOk(reason);
  /* «حذف» in the dialog: its history is read again first (a change he just made may have made it a sale), then the
     order is deleted only if it was never a sale (remove) */
  const removeChecked = async (id: number) => {
    if (deleting.current || !deleteReasonOk(reason)) return;
    deleting.current = true;
    setDeleteFailed(false);
    setDeleteChecking(true);
    const got = await afterDeleteCheck(deleteTurn.current, () => deleteTurn.current, async () => (serverMode() ? await handFactsNow() : new Map<number, OrderFacts>()));
    /* he closed the dialog (or opened it again) while the read was on its way: nothing deleted; closing reset the
       dialog's state already (r3 PR #47) */
    if (got.kind === "gone") return;
    deleting.current = false;
    setDeleteChecking(false);
    /* not read (offline, a slow or busy server): nothing deleted, and the dialog stays open with his reason and says why,
       so he can try again (r2 PR #47: it closed with no word, and every try failed the same way) */
    if (got.kind === "failed") return setDeleteFailed(true);
    setHandFacts(got.facts);
    remove(id, got.facts);
  };

  /* ---------------- the board (the owner's mock-up of 13 Dec 2026, V.orders) ---------------- */

  const live = all.filter((x) => onBoard(x) && (BOARD_STAGES as readonly StatusKey[]).includes(x.status));
  /* «تصفية» (OrderFilter.tsx, shared with the archive), its choices worked out from the orders on the board */
  const filterBox = useOrderFilter(lang, live);
  const { n: ofN, match: ofMatch } = filterBox;
  const byNew = (a: Row, z: Row) => z.created - a.created;
  const columns = BOARD_STAGES.map((k) => ({ k, list: live.filter((x) => x.status === k && ofMatch(x)).sort(byNew) }));
  /* a stage with orders the page has not loaded yet (its count is every order's, not only the loaded ones) */
  const hasOlder = (k: Stage) => !!cursor && counts[k] > live.filter((x) => x.status === k).length;
  /* the table: every order on the board, one status, or the archived ones. Cancelled and refunded orders are in the
     archive (components/orderArchive.ts), so their chips show them from there (that status's own archive pages), with
     any he put back on the board. With Diwan's archive off there is no archive: they are board orders like the others,
     with the board's own "Load more" (the archive's pages would be empty) */
  const closedChip = setting.on && chip !== "all" && chip !== "arch" && archivedAtOnce(chip);
  const archKey = layout === "table" && (chip === "arch" || closedChip) ? (chip === "arch" ? "view=archive" : `view=archive&status=${chip}`) : "";
  const archRows = arch && arch.key === archKey ? arch.rows : null;
  /* every order the page holds: the board's pages and the archive list open in the table (an archived order is only in
     the latter), so clicking one opens it, the selection bar prints it and a status change shows on it */
  const pageRows = archRows ? [...all, ...archRows.filter((x) => !all.some((y) => keyOf(y) === keyOf(x)))] : all;
  const current = pageRows.find((x) => keyOf(x) === selected) ?? null;
  panelOf.current = current && keyOf(current);
  /* (one moved off the archive from here is on the board again: it leaves «المؤرشفة») */
  const archivedList = useMemo(
    () => [...orders.filter((x) => !onBoard(x)), ...(archRows ?? []).filter((x) => !!x.archived)].sort(byNew),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, archRows, setting.on, setting.hours],
  );
  const tableRows = (
    chip === "arch"
      ? archivedList
      : closedChip
        ? [...all.filter((x) => x.status === chip), ...(archRows ?? []).filter((x) => x.status === chip && !all.some((y) => keyOf(y) === keyOf(x)))].sort(byNew)
        : all.filter((x) => onBoard(x) && (chip === "all" || x.status === chip)).sort(byNew)
  ).filter(ofMatch);
  /* that list on its way for the first time, and one that did not come (its key), with "Try again" */
  const [archFailed, setArchFailed] = useState("");
  const [archTry, setArchTry] = useState(0);
  const archBad = !!archKey && archFailed === archKey;
  const archLoading = !!archKey && serverMode() && !archRows && !archBad;
  useEffect(() => {
    setArchMore("idle");
    setArchFailed("");
    if (!archKey || !serverMode()) return;
    const req = new AbortController();
    const newer = changes.since(changes.now());
    fetch(`/api/orders?${archKey}`, { credentials: "same-origin", cache: "no-store", signal: req.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { orders?: unknown; next?: unknown } | null) => {
        if (req.signal.aborted) return;
        if (!j || !Array.isArray(j.orders)) return setArchFailed(archKey);
        const rows = serverRows(j.orders);
        const next = typeof j.next === "string" ? j.next : null;
        setArch((a) => ({ key: archKey, rows: restart(a?.key === archKey ? a.rows : [], rows, newer), next }));
        /* an older copy among the board's pages (closed elsewhere since) never stands in for the server's row */
        setServerOrders((list) => settle(list, rows, inArch(archKey), !!next, newer));
      })
      .catch(() => {
        /* offline: the ones kept in this browser, and a word that the others did not come */
        if (!req.signal.aborted) setArchFailed(archKey);
      });
    return () => req.abort();
  }, [archKey, archTry, listTurn, changes]);
  /* whether an order, by its copy here, is in the archive list with this key */
  const inArch = (key: string) => {
    const st = new URLSearchParams(key).get("status");
    return (x: Row) => !!x.archived && (!st || x.status === st);
  };
  /* "Load more" under the archive's chips: the next older page of that list, added below */
  const loadArchMore = () => {
    if (!arch || arch.key !== archKey || !arch.next || archMore === "busy") return;
    const { key, next } = arch;
    setArchMore("busy");
    const newer = changes.since(changes.now());
    fetch(`/api/orders?${key}&before=${encodeURIComponent(next)}`, { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { orders?: unknown; next?: unknown } | null) => {
        if (!j || !Array.isArray(j.orders)) return setArchMore("failed");
        const more = serverRows(j.orders);
        const after = typeof j.next === "string" ? j.next : null;
        /* another chip picked meanwhile: its own list is left as it is */
        setArch((a) => (a && a.key === key ? { key, rows: upsert(a.rows, more, newer), next: after } : a));
        setServerOrders((list) => settle(list, more, inArch(key), !!after, newer, next));
        setArchMore("idle");
      })
      .catch(() => setArchMore("failed"));
  };

  /* the board fits the window with no page scroll (wip/fit-board.js): the columns take the height left under the title,
     the archive box and the line under it; a stage with many orders scrolls inside its own column */
  useEffect(() => {
    if (layout !== "board") return;
    const fit = () => {
      const bd = boardRef.current;
      const col = bd?.querySelector<HTMLElement>(".ob-col");
      const wrap = wrapRef.current;
      if (!bd || !col || !wrap) return;
      const pad = parseFloat(getComputedStyle(wrap.closest("main") ?? wrap).paddingBottom) || 0;
      for (let i = 0; i < 2; i++) {
        const bottom = wrap.getBoundingClientRect().bottom + window.scrollY + pad;
        const h = Math.min(640, Math.max(240, Math.floor(col.offsetHeight + (window.innerHeight - bottom))));
        if (Math.abs(h - col.offsetHeight) < 1) break;
        bd.style.setProperty("--board-h", `${h}px`);
      }
    };
    fit();
    let t = 0;
    const onResize = () => {
      window.clearTimeout(t);
      t = window.setTimeout(fit, 60);
    };
    window.addEventListener("resize", onResize);
    void document.fonts?.ready.then(fit);
    return () => {
      window.removeEventListener("resize", onResize);
      window.clearTimeout(t);
    };
  }, [layout, serverState]);

  /* a move asks first (the confirm box). Its line about the customer's email comes from the server's own rule for this
     order and step (GET /api/orders/<id>?status=, server/orderNotices.ts orderNoticeGoes); not reached: no line */
  const askMove = (row: Row, to: StatusKey) => {
    const box: ConfirmAsk = {
      title: b.changeTitle,
      number: row.id,
      customer: row.customer,
      from: { status: row.status, label: orderStatusName(row, lang) },
      to: { status: to, label: o.statuses[to] },
      mail: false,
      yes: b.proceed,
      onYes: async () => {
        const stuck: StockLine[] = [];
        const no = await setOrderStatus(row, to, stuck);
        /* an earlier move of it is still on its way: not made, and said */
        if (no === "") toast(o.statusFailed, "", true);
        else if (no) toast(no, "", true);
        else toast(b.updated.replace("{n}", String(row.id)), o.statuses[to]);
        sayNotBack(stuck, keyOf(row));
      },
    };
    setAsk(box);
    if (!row.serverId || !row.email || !STEP_OF_STATUS[to]) return;
    fetch(`/api/orders/${row.serverId}?status=${to}`, { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { mail?: unknown } | null) => j?.mail === true && setAsk((a) => (a === box ? { ...box, mail: true } : a)))
      .catch(() => {
        /* offline: nothing is promised */
      });
  };
  const shakeAt = (at: string) => setShake((x) => ({ at, n: (x?.n ?? 0) + 1 }));
  const skipText = (row: Row) => {
    const nx = nextStage(row.status);
    return `${b.noSkip}${nx ? `\n${b.noSkipMove.replace("{status}", o.statuses[nx])}` : ""}`;
  };

  /* Archiving: only delivered orders, and only while Diwan has the archive on. A store order goes through the server
     (POST /api/orders/archive); one kept in this browser keeps its mark there. It stays a delivered order everywhere
     else (home page, Reports). */
  /* (only the ones on the board: one in the archive already is not counted there, and has nowhere to go). Gives the rows
     that did not move */
  /* (gives the ones to try again, and whether it already said what happened) */
  const archiveRows = async (asked: Row[]): Promise<{ left: Row[]; said: boolean }> => {
    const rows = asked.filter(onBoard);
    if (!setting.on || !rows.length || rows.some((x) => x.status !== "delivered")) return { left: asked, said: true };
    const now = Date.now();
    const locals = rows.filter((x) => !x.serverId).map((x) => x.id);
    if (locals.length) change(ordersNow.current.map((x) => (locals.includes(x.id) ? { ...x, archived: now, boardAt: undefined } : x)), (l) => undoWords[l].added(0), undefined, undefined, true);
    const ids = rows.flatMap((x) => (x.serverId ? [x.serverId] : []));
    if (!ids.length) return { left: [], said: false };
    const mark = (on: boolean, part: string[]) => {
      const these = new Set(part);
      const put = (x: Row): Row => (x.serverId && these.has(x.serverId) ? { ...x, archived: on ? now : undefined } : x);
      serverNow.current = serverNow.current.map(put);
      setServerOrders((list) => list.map(put));
      setArch((a) => a && { ...a, rows: a.rows.map(put) });
      setServerCounts((c) => (c ? { ...c, delivered: Math.max(0, c.delivered + (on ? -part.length : part.length)) } : c));
      setServerTotal((n) => Math.max(0, n + (on ? -part.length : part.length)));
    };
    changes.start(ids);
    mark(true, ids);
    /* the ones moved elsewhere meanwhile, as the server has them now */
    const stayed: Row[] = [];
    const left = await archiveInBatches(ids, async (part) => {
      const r = await fetch("/api/orders/archive", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: part, archived: true }) });
      if (!r.ok) return false;
      stayed.push(...serverRows(((await r.json().catch(() => null)) as { stayed?: unknown } | null)?.stayed));
      return true;
    });
    changes.end(ids);
    if (!left.length && !stayed.length) return { left: [], said: false };
    /* the parts that did not move are back on the board, and each one moved elsewhere where it is now */
    mark(false, [...left, ...stayed.flatMap((x) => x.serverId ?? [])]);
    if (stayed.length) {
      const newer = changes.since(changes.now());
      serverNow.current = upsert(serverNow.current, stayed, newer);
      setServerOrders((list) => upsert(list, stayed, newer));
      setServerCounts((c) => c && stayed.filter((x) => !newer(x.serverId)).reduce((n, x) => countMove(n, { status: "delivered", onBoard: true }, { status: x.status, onBoard: onBoard(x) }), c));
    }
    const said = archiveNote(lang, { total: rows.length, left: left.length, stayed: stayed.map((x) => x.id) });
    toast(said.title, said.hint, true);
    const stay = new Set(left);
    return { left: rows.filter((x) => x.serverId && stay.has(x.serverId)), said: true };
  };
  /* the delivered card flies into the archive box's icon, the box gulps it (wip mock-up archBind) */
  const flyToArchive = (row: Row, done: () => void) => {
    const card = document.querySelector<HTMLElement>(`[data-order-key="${keyOf(row)}"]`);
    const icon = document.querySelector<HTMLElement>(".ob-strip .as-ic");
    if (!card || !icon || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
    const c = card.getBoundingClientRect();
    const d = icon.getBoundingClientRect();
    const g = card.cloneNode(true) as HTMLElement;
    g.classList.remove("drag");
    g.style.cssText = `position:fixed;margin:0;z-index:200;pointer-events:none;left:${c.left}px;top:${c.top}px;width:${c.width}px;transform-origin:center`;
    (card.closest(".ob") ?? document.body).appendChild(g);
    card.style.visibility = "hidden";
    const dx = d.left + d.width / 2 - (c.left + c.width / 2);
    const dy = d.top + d.height / 2 - (c.top + c.height / 2);
    g.animate(
      [
        { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1 },
        { transform: `translate(${dx * 0.55}px,${dy * 0.55 - 60}px) scale(.55) rotate(-8deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px,${dy}px) scale(.06) rotate(-18deg)`, opacity: 0.2 },
      ],
      { duration: 620, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" },
    );
    window.setTimeout(() => {
      g.remove();
      card.style.visibility = "";
      done();
    }, 640);
  };
  const dropOnArchive = (row: Row) => {
    if (row.status !== "delivered") {
      shakeAt("arch");
      return toast(b.archiveNope, b.archiveFirst, true);
    }
    flyToArchive(row, () => {
      void archiveRows([row]).then(({ said }) => {
        if (said) return;
        setGulp((n) => n + 1);
        toast(b.archivedOne.replace("{n}", String(row.id)), b.archivedOneHint);
      });
    });
  };

  /* clicking an order: Ctrl/⌘+click starts the selection with it (like files in Windows); while selecting, a click picks
     or unpicks it; otherwise it opens its panel */
  const pick = (row: Row) => (e: React.MouseEvent | React.KeyboardEvent) => {
    const k = keyOf(row);
    const toggle = () =>
      setSel((s0) => {
        const s1 = new Set(s0);
        if (s1.has(k)) s1.delete(k);
        else s1.add(k);
        return s1;
      });
    if (!selMode && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      setSelMode(true);
      return toggle();
    }
    if (selMode) return toggle();
    setSelected(k);
  };
  const selectAll = (rows: Row[]) => {
    const keys = rows.map(keyOf);
    setSel((s0) => {
      const every = keys.every((k) => s0.has(k));
      const s1 = new Set(s0);
      keys.forEach((k) => (every ? s1.delete(k) : s1.add(k)));
      return s1;
    });
  };
  const allPicked = (rows: Row[]) => rows.length > 0 && rows.every((x) => sel.has(keyOf(x)));
  const picked = pageRows.filter((x) => sel.has(keyOf(x)));
  const anyNext = picked.some((x) => nextStage(x.status));
  const allDone = picked.length > 0 && picked.every((x) => x.status === "delivered" && onBoard(x)) && setting.on;
  const endSelection = () => {
    setSelMode(false);
    setSel(new Set());
  };
  const bulkNext = async () => {
    const going = picked.flatMap((x) => {
      const nx = nextStage(x.status);
      return nx ? [{ x, nx }] : [];
    });
    const kept = going.length < picked.length;
    /* unpicked at once, so a second press never moves them another stage; said once they are all answered */
    setSel(new Set());
    const stuck: StockLine[] = [];
    const answers = await Promise.all(
      going.map(async ({ x, nx }) => {
        const why = await setOrderStatus(x, nx, stuck);
        return { x, why };
      }),
    );
    const refused = answers.flatMap(({ x, why }) => (why === null ? [] : [{ x, why }]));
    const moved = answers.length - refused.length;
    if (moved) toast(b.movedNext.replace("{x}", String(moved)), refused.length ? "" : kept ? b.movedNextKept : b.movedNextEach);
    refused.filter(({ why }) => why).slice(0, 3).forEach(({ x, why }) => toast(`${b.order} \u2066#${x.id}\u2069`, why, true));
    sayNotBack(stuck);
    if (!refused.length) return;
    /* the ones that did not move are selected again, so he sees which */
    setSelMode(true);
    setSel((s0) => new Set([...s0, ...refused.map(({ x }) => keyOf(x))]));
  };
  const bulkArchive = () => {
    const rows = picked;
    endSelection();
    void archiveRows(rows).then(({ left, said }) => {
      if (!said) return toast(rows.length === 1 ? b.archivedOne.replace("{n}", String(rows[0].id)) : b.archivedMany(rows.length), rows.length === 1 ? b.archivedOneHint : b.archivedManyHint);
      if (!left.length) return;
      /* the ones that did not move are selected again, so he sees which and can try them once more */
      setSelMode(true);
      setSel(new Set(left.map(keyOf)));
    });
  };

  /* the archive's rule, as the board's «?» and the table's «المؤرشفة» say it */
  const whenWords = (h: number) => (lang === "en" ? b.archiveWhen(h).replace(/^After/, "after") : b.archiveWhen(h));
  const rule = !setting.on ? "" : setting.hours > 0 ? b.ruleAuto(whenWords(setting.hours)) : b.ruleManual;

  /* the manual order panel's lists, read when it opens: his products, his own delivery's cities and fee */
  const manual = useMemo(() => {
    if (!creating) return null;
    const ship = loadSetup()?.shipping;
    let products: ReturnType<typeof parseList<NonNullable<ReturnType<typeof cleanProduct>>>> = [];
    /* a store registered for sales tax (its invoice settings): each line keeps its product's VAT rate, from Diwan's list
       only once this page heard it from the server (R33: never the starting values or an old copy kept in this browser),
       and the order keeps the store's tax number as it is now */
    let invoice: ReturnType<typeof cleanInvoice> | null = null;
    try {
      products = parseList(localStorage.getItem("seen-products"), cleanProduct);
      invoice = cleanInvoice(JSON.parse(localStorage.getItem(INVOICE_KEY) ?? "null"));
    } catch {
      /* storage blocked: no products to pick */
    }
    const tax = handOrderTax(taxRegistered(invoice), settingsHeard, platform.sales_tax);
    return {
      products,
      tax: tax.tax,
      taxWaiting: tax.unheard,
      taxNumber: taxNumberAtSale(invoice),
      cities: ownCities(ship?.cities),
      fee: typeof ship?.fee === "number" ? ship.fee : null,
    };
  }, [creating, platform, settingsHeard]);
  /* the panel opens before Bastah's settings came (or the last ask failed): ask again now, so its lines can keep a rate */
  useEffect(() => {
    if (creating && !settingsHeard) void refreshPublicSettings(true);
  }, [creating, settingsHeard]);

  const loading = serverState === "loading";
  /* no orders at all (none on the board, none in the archive on the server or in this browser): the app's one empty
     state instead of the board or the table, with «+ طلب جديد» in it; the filter, «تحديد» and board/table switch are
     gone too, nothing to sort through (owner, 16 Dec 2026) */
  const noOrders = !loading && serverState !== "failed" && all.length === 0 && archivedList.length === 0 && serverArchived === 0;
  /* under the archive's chips: their own "Load more" (the board's pages are not theirs) */
  const archLine = archRows && (!!arch?.next || archMore === "failed") && (
    <div className="mt-3 flex flex-col items-center gap-2 text-sm">
      {arch?.next && (
        <button type="button" onClick={loadArchMore} disabled={archMore === "busy"} className="ob-btn ob-btn--ghost ob-btn--sm">
          {archMore === "busy" ? o.loadingMore : o.loadMore}
        </button>
      )}
      {archMore === "failed" && <p role="alert" className="text-xs text-rose-600">{o.moreFailed}</p>}
    </div>
  );
  const moreLine = pager && pager.total > 0 && (pager.n < pager.total || !!pager.more) && (
    <div className="mt-3 flex flex-col items-center gap-2 text-sm">
      <p className="text-xs text-muted">{pager.words.replace("{n}", countNum(pager.n)).replace("{total}", countNum(pager.total))}</p>
      {pager.more && (
        <button type="button" onClick={() => loadMore()} disabled={moreLoading} className="ob-btn ob-btn--ghost ob-btn--sm">
          {moreLoading && !moreOf ? o.loadingMore : o.loadMore}
        </button>
      )}
      {moreFailed && !moreOf && <p role="alert" className="text-xs text-rose-600">{o.moreFailed}</p>}
    </div>
  );

  return (
    <div className="dash min-h-screen bg-page">
      <Suspense fallback={null}>
        <OpenFromAddress onOpen={setWantOpen} />
      </Suspense>
      <DashboardBar active="orders" subtabs={o.tabs} subHrefs={["/orders", "/orders/invoices"]} activeSub={0} />

      <main data-lang-fade className="ob mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {/* PARITY: use <PageHead> (eyebrow pill + icon, title with the accent word, the line under it) */}
        <span className="ob-eyebrow ob-reveal">
          <TwoTone {...IC.orders} size={15} />
          {b.eyebrow}
        </span>
        <div className="ob-head ob-reveal">
          <div>
            <h1>
              {b.titleA}
              <span className="ob-accent">{b.titleAccent}</span>
              <span className="ob-help">
                <button type="button" aria-label={b.helpTitle} aria-describedby="ob-help-tip">
                  <TwoTone {...IC.help} size={22} />
                </button>
                <span id="ob-help-tip" className="ob-tip" role="tooltip">
                  <b>{b.helpTitle}</b>
                  <span>{b.helpText}{rule}</span>
                </span>
              </span>
            </h1>
            <p>{b.sub}</p>
          </div>
          {!noOrders && (
          <div className="flex flex-wrap items-center gap-2.5">
            {filterBox.button}
            <button type="button" className={`ob-btn ob-btn--ghost${selMode ? " ob-btn--on" : ""}`} aria-pressed={selMode} onClick={() => (selMode ? endSelection() : setSelMode(true))}>
              {selMode ? b.doneSelecting : b.select}
            </button>
            {/* PARITY: use <GlidingPill> (the shared gliding pill) */}
            <div className="ob-tabs" role="group">
              <button type="button" aria-pressed={layout === "board"} onClick={() => setLayout("board")}>{b.board}</button>
              <button type="button" aria-pressed={layout === "table"} onClick={() => setLayout("table")}>{b.table}</button>
            </div>
            {/* a new order's number follows his store's orders: it waits until they are in */}
            <button type="button" className="ob-btn ob-btn--ink" onClick={() => setCreating(true)} disabled={serverState !== "ready"} title={serverState !== "ready" ? o.newOrderWait : undefined}>
              + {o.newOrder}
            </button>
          </div>
          )}
        </div>

        {/* the first list of his store orders did not come: said, with "Try again" */}
        {serverState === "failed" && (
          <p role="alert" className="mb-3 text-sm text-rose-600">
            {o.loadFailed}{" "}
            <button type="button" onClick={() => retryServer.current()} className="font-semibold underline">{o.retry}</button>
          </p>
        )}

        {noOrders ? (
          <EmptyState
            icon={<TwoTone {...IC.orders} size={48} />}
            title={o.listEmpty}
            hint={o.listEmptyHint}
            className="ob-reveal"
            action={{ label: <>+ {o.newOrder}</>, onClick: () => setCreating(true), disabled: serverState !== "ready" }}
          />
        ) : layout === "board" ? (
          <div ref={wrapRef}>
            <div ref={boardRef} className={`ob-board ob-reveal${selMode ? " ob-sel" : ""}`}>
              {columns.map(({ k, list }) => {
                const state = !drag ? "" : drag.status === k ? "home" : canMove(drag.status, k) ? "can" : "cant";
                const isOver = over === k;
                return (
                  <section
                    key={`${k}-${shake?.at === k ? shake.n : 0}`}
                    data-dsb-gap
                    aria-label={o.statuses[k]}
                    className={`ob-col ${state}${isOver ? (state === "cant" ? " over-no" : state === "can" ? " over" : "") : ""}${shake?.at === k ? " shake" : ""}`}
                    data-no={state === "cant" && drag ? skipText(drag) : undefined}
                    onDragOver={(e) => {
                      if (!drag) return;
                      e.preventDefault();
                      if (over !== k) setOver(k);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((x) => (x === k ? null : x));
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const row = drag;
                      setDrag(null);
                      setOver(null);
                      if (!row || row.status === k) return;
                      if (!canMove(row.status, k)) {
                        shakeAt(k);
                        const nx = nextStage(row.status);
                        return toast(b.noSkip, nx ? b.noSkipMove.replace("{status}", o.statuses[nx]) : "", true);
                      }
                      askMove(row, k);
                    }}
                  >
                    <h3>
                      <StagePill status={k} label={o.statuses[k]} />
                      {selMode && list.length > 0 && (
                        <button type="button" className={`ob-selcol${allPicked(list) ? " on" : ""}`} title={b.selectStage} aria-label={b.selectAll} aria-pressed={allPicked(list)} onClick={() => selectAll(list)}>
                          <span className="ob-ck" />
                        </button>
                      )}
                      <span className="n">{loading ? "" : ofN ? list.length : Math.max(list.length, counts[k as Stage])}</span>
                    </h3>
                    {loading ? (
                      [0, 1].map((i) => <Skeleton key={i} className="mb-2 h-[86px] w-full !rounded-[14px]" />)
                    ) : list.length ? (
                      list.map((x, i) => (
                        <OrderCard
                          key={keyOf(x)}
                          row={x}
                          lang={lang}
                          index={i}
                          selecting={selMode}
                          on={sel.has(keyOf(x))}
                          dragging={!!drag && keyOf(drag) === keyOf(x)}
                          draggable={!selMode}
                          onOpen={pick(x)}
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", String(x.id));
                            e.dataTransfer.effectAllowed = "move";
                            setDrag(x);
                          }}
                          onDragEnd={() => {
                            setDrag(null);
                            setOver(null);
                          }}
                        />
                      ))
                    ) : hasOlder(k) ? (
                      <div className="ob-empty-col">
                        <p className="mb-3">{ofN ? o.stageNoMatch : o.stageOlder}</p>
                        <button type="button" onClick={() => loadMore(k)} disabled={moreLoading} className="ob-btn ob-btn--ghost ob-btn--sm">
                          {moreLoading && moreOf === k ? o.loadingMore : o.loadMore}
                        </button>
                        {moreFailed && moreOf === k && <p role="alert" className="mt-2 text-rose-600">{o.moreFailed}</p>}
                      </div>
                    ) : (
                      <div className="ob-empty-col">{b.dropHere}</div>
                    )}
                  </section>
                );
              })}
            </div>
            {/* the archive box under the board: drop a delivered order on it, or click it to open the Archive page.
                Gone while Diwan has the archive switched off (platform setting order_archive). */}
            {setting.on && (
              <div className="ob-archrow">
              <button
                key={`arch-${shake?.at === "arch" ? shake.n : 0}-${gulp}`}
                type="button"
                className={`ob-strip${drag ? (drag.status === "delivered" ? " ready" : " nope") : ""}${over === "arch" && drag?.status === "delivered" ? " over" : ""}${gulp ? " gulp" : ""}${shake?.at === "arch" ? " shake" : ""}`}
                onClick={() => router.push("/orders/archive")}
                onDragOver={(e) => {
                  if (!drag) return;
                  e.preventDefault();
                  if (over !== "arch") setOver("arch");
                }}
                onDragLeave={() => setOver((x) => (x === "arch" ? null : x))}
                onDrop={(e) => {
                  e.preventDefault();
                  const row = drag;
                  setDrag(null);
                  setOver(null);
                  if (row) dropOnArchive(row);
                }}
              >
                <span className="as-ic"><TwoTone {...IC.archive} size={30} /></span>
                <span className="as-t">
                  <b>{b.archive}</b>
                  <small>{!drag ? b.archiveIdle : drag.status === "delivered" ? b.archiveDrop : b.archiveNope}</small>
                </span>
                <span className="as-go">
                  {b.archiveOpen} <span aria-hidden>{lang === "ar" ? "←" : "→"}</span>
                </span>
              </button>
              <ArchiveTime
                lang={lang}
                setting={setting}
                toast={toast}
                onSaved={(s) => {
                  setArchive(s);
                  refreshServer.current();
                }}
              />
              </div>
            )}
            {moreLine}
          </div>
        ) : (
          <div className="ob-cardbox ob-reveal">
            {/* PARITY: use <GlidingPill> for the chips */}
            <div className="ob-chips mb-3" role="group">
              {([["all", b.all], ...BOARD_STAGES.map((k) => [k, o.statuses[k]]), ...(setting.on ? [["arch", b.archived]] : []), ["cancelled", o.statuses.cancelled], ["refunded", o.statuses.refunded]] as [StatusKey | "all" | "arch", string][]).map(([k, l]) => (
                <button key={k} type="button" className="ob-chip" aria-pressed={chip === k} onClick={() => setChip(k)}>{l}</button>
              ))}
            </div>
            {chip === "arch" && <p className="ob-note">{rule}</p>}
            <table className="ob-table dk-money-tbl">
              <thead>
                <tr>
                  {selMode && (
                    <th className="ck">
                      <button type="button" className={`ob-selcol${allPicked(tableRows) ? " on" : ""}`} aria-label={b.selectAll} aria-pressed={allPicked(tableRows)} onClick={() => selectAll(tableRows)}>
                        <span className="ob-ck" />
                      </button>
                    </th>
                  )}
                  <th>#</th>
                  <th>{b.colCustomer}</th>
                  <th>{b.colPayment}</th>
                  <th>{b.colStatus}</th>
                  <th style={{ textAlign: "end" }}>{b.colTotal}</th>
                </tr>
              </thead>
              <tbody>
                {loading || (archLoading && !tableRows.length)
                  ? [0, 1, 2].map((i) => (
                      <tr key={i}>
                        <td colSpan={selMode ? 6 : 5}><Skeleton className="h-5 w-full" /></td>
                      </tr>
                    ))
                  : tableRows.map((x) => (
                      <tr
                        key={keyOf(x)}
                        data-order-key={keyOf(x)}
                        tabIndex={0}
                        className={sel.has(keyOf(x)) ? "on" : ""}
                        onClick={pick(x)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            pick(x)(e);
                          }
                        }}
                      >
                        {selMode && (
                          <td className={`ck${sel.has(keyOf(x)) ? " on" : ""}`}>
                            <span className="ob-ck" />
                          </td>
                        )}
                        <td className="text-[var(--o-muted)]"><bdi dir="ltr">#{x.id}</bdi></td>
                        <td>
                          <span dir="auto">{x.customer}</span>
                          <div className="text-[11.5px] text-[var(--o-muted)]">{placeOf(x, lang)}</div>
                        </td>
                        <td><PayMark pay={x.pay} way={noticeWay(x)} lang={lang} short className="dk-way" /></td>
                        <td><StagePill status={x.status} label={orderStatusName(x, lang)} className="dk-stage" /></td>
                        <td style={{ textAlign: "end" }}>
                          <span dir="ltr" className="font-semibold">{merchantMoney(x.total)} {lang === "ar" ? "د.أ" : "JOD"}</span>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
            {archLoading && !!tableRows.length && <p role="status" className="mt-3 text-center text-sm text-muted">{o.loadingMore}</p>}
            {archBad && (
              <p role="alert" className="mt-3 text-sm text-rose-600">
                {o.loadFailed}{" "}
                <button type="button" onClick={() => setArchTry((n) => n + 1)} className="font-semibold underline">{o.retry}</button>
              </p>
            )}
            {!loading && !archLoading && !archBad && serverState !== "failed" && !tableRows.length && <EmptyState compact live icon={<TwoTone {...IC.orders} size={32} />} hint={ofN ? o.noMatch : chip === "arch" ? b.archiveEmpty : all.length === 0 && !archKey ? o.listEmpty : b.chipEmpty} className="mt-3" />}
            {archKey ? archLine : moreLine}
          </div>
        )}
      </main>

      {/* the dark selection bar that springs up from the bottom */}
      <div className={`ob ob-selbar${selMode && picked.length ? " on" : ""}`} role="region" aria-label={b.selectedRegion}>
        {picked.length > 0 && (
          <>
            <b>{picked.length === 1 ? b.selectedOne : b.selectedMany(picked.length)}</b>
            <span className="sep" />
            {anyNext && <button type="button" className="next" onClick={() => void bulkNext()}>{b.nextStage}</button>}
            {allDone && <button type="button" onClick={bulkArchive}>{b.toArchive}</button>}
            {platform.invoice_printing.on && <button type="button" onClick={() => setPrintQueue(picked)}>{b.printAll}</button>}
            <button type="button" className="x" aria-label={b.clearSelection} onClick={() => setSel(new Set())}>✕</button>
          </>
        )}
      </div>

      {filterBox.pop}

      {current && (
        <OrderPanel
          row={current}
          lang={lang}
          onClose={() => setSelected(null)}
          /* «نقل إلى: X» moves it on one stage at once (the mock-up's panel asks nothing), with the toast */
          onMove={async (to) => {
            const stuck: StockLine[] = [];
            const no = await setOrderStatus(current, to, stuck);
            /* the second press of a double click */
            if (no === "") return;
            if (no) toast(no, "", true);
            else toast(b.updatedPanel, o.statuses[to]);
            sayNotBack(stuck, keyOf(current));
          }}
          invoice={
            /* «الفاتورة»: the order's A4 invoice, to print (owner's mock-up, 13 Dec 2026). Diwan can switch invoice
               printing off for every store (platform setting invoice_printing): then there is no button. */
            platform.invoice_printing.on && (
              <button type="button" onClick={() => setInvoiceOpen(true)} aria-haspopup="dialog" className="inline-flex items-center gap-2 rounded-full border border-fg/10 bg-card px-4 py-[9px] text-[13px] font-semibold transition hover:bg-soft">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M7 3.5h7l4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" fill="var(--icon-tint)" stroke="none" />
                  <g stroke="var(--icon-line)">
                    <path d="M7 3.5h7l4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z" />
                    <path d="M14 3.5V8h4.5M9 12.5h6M9 16h4" />
                  </g>
                </svg>
                {o.invoiceBtn}
              </button>
            )
          }
          payAction={<PayReceived key={keyOf(current)} row={current} lang={lang} onPay={markPaid} />}
          extras={panelExtras(current)}
        />
      )}

      {ask && <ConfirmMove ask={ask} lang={lang} onClose={() => setAsk(null)} />}

      {invoiceOpen && current && <OrderInvoice order={current} lang={lang} onClose={() => setInvoiceOpen(false)} />}
      {/* «طباعة الفواتير»: each selected order's invoice in turn (closing one opens the next) */}
      {printQueue.length > 0 && <OrderInvoice key={keyOf(printQueue[0])} order={printQueue[0]} lang={lang} onClose={() => setPrintQueue((q) => q.slice(1))} />}

      {confirmDelete && current && (
        <div className="ob-over fixed inset-0 z-[96] grid place-items-center overflow-y-auto bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && closeDelete()}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void removeChecked(current.id);
            }}
            noValidate
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="d-title"
            className="dash my-8 w-full max-w-lg rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10"
          >
            <h2 id="d-title" className="text-lg font-bold">{o.delete} <span dir="ltr">#{current.id}</span></h2>
            <label htmlFor="d-reason" className="mb-2 mt-5 block text-sm font-semibold">{o.deleteReason}<RequiredMark /></label>
            <textarea
              id="d-reason"
              ref={reasonRef}
              rows={4}
              dir="auto"
              aria-required
              aria-describedby="d-hint"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              readOnly={deleteChecking}
              placeholder={o.deleteReasonPh}
              maxLength={DELETE_REASON.max}
              className={`${field} block resize-y py-3 leading-relaxed`}
            />
            <p id="d-hint" className="mt-1.5 flex justify-between gap-3 text-xs text-muted">
              <span>{o.deleteReasonHint.replace("{min}", String(DELETE_REASON.min))}</span>
              <span dir="ltr">{reason.length}/{DELETE_REASON.max}</span>
            </p>
            {deleteFailed && <p role="alert" className="mt-4 text-sm text-rose-600">{o.deleteCheckFailed}</p>}
            {deleteChecking && <p role="status" className="mt-4 text-sm text-muted">{o.deleteChecking}</p>}
            <div className="mt-6 flex gap-3">
              <button type="submit" disabled={!reasonOk || deleteChecking} aria-busy={deleteChecking || undefined} className="h-12 flex-1 rounded-xl bg-rose-600 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-rose-600">{o.deleteYes}</button>
              <button type="button" onClick={closeDelete} disabled={deleteChecking} className="h-12 rounded-xl border border-fg/20 px-6 text-sm font-semibold transition hover:bg-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent">{o.cancel}</button>
            </div>
          </form>
        </div>
      )}

      {creating && manual && <ManualOrderPanel lang={lang} products={manual.products} tax={manual.tax} taxWaiting={manual.taxWaiting} taxNumber={manual.taxNumber} cities={manual.cities} fee={manual.fee} way="own" onClose={() => setCreating(false)} onCreate={createManual} />}

      <Toasts list={toasts} />
    </div>
  );

  /* What the order panel keeps that the mock-up has no place for (owner, 13 Dec 2026: they stay): reaching the customer,
     the Bastah Ship state, the customer's note, where a manual order came from, cancelling or refunding (and bringing one
     back), and deleting an order he added himself. How it is paid sits in the panel's order summary. */
  function panelExtras(row: Row) {
    const dial = row.phone ? dialOf(row.phone) : null;
    const store = loadSetup()?.name?.trim() ?? "";
    const waText = (store ? o.waText.replace("{store}", store) : o.waTextNoStore).replace("{n}", String(row.id));
    const offNow = off(row.status);
    /* cancelling and refunding stay statuses of their own, off the board; a cancelled or refunded order can go back */
    const choices = STATUS_KEYS.filter((k) => k === row.status || k === "cancelled" || k === "refunded" || offNow);
    return (
      <div className="mt-5 grid gap-3">
        {(dial?.wa || maskEmail(row.email)) && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {/* no «اتصال» call button here (owner, 19 Dec 2026): WhatsApp and «راسل العميل» reach the customer */}
            {dial?.wa && <a href={`https://wa.me/${dial.wa}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer" className={contactBtn}>{o.whatsapp}</a>}
            {/* «راسل العميل» (owner, 19 Dec 2026): a subject and a message Bastah's server sends to the customer's full
                email, which never reaches this page; a store order only (the tour shows it with sending off) */}
            {maskEmail(row.email) && (row.serverId || tour) && (
              <button type="button" onClick={() => setMailing(keyOf(row))} className={contactBtn}>{o.messageCustomer}</button>
            )}
            {/* the customer's email masked, as text (owner, 18 Dec 2026: the merchant never sees a customer's full email,
                components/safeEmail.ts); no mailto: the order emails reach the customer from Bastah's server */}
            {maskEmail(row.email) && <bdi dir="ltr" className="text-[var(--o-muted)]">{maskEmail(row.email)}</bdi>}
          </div>
        )}
        {mailing === keyOf(row) &&
          createPortal(
            /* above the order's drawer and its scrim (orders.css .ob-drawer 71), like the board's own dialogs (.ob-dlg);
               .ob-over: Escape closes only this form, not the drawer under it (OrderBoard.tsx OrderPanel) */
            <div className="ob-over relative z-[90]">
              <OrderMessageDialog lang={lang} orderId={row.serverId ?? ""} number={row.id} email={maskEmail(row.email)} tour={tour || !row.serverId} onClose={() => setMailing(null)} />
            </div>,
            document.body,
          )}
        {row.channel === 0 && row.source !== undefined && (
          <p className="text-xs text-[var(--o-muted)]">{o.channel}: {o.channels[0]} · {o.sources[row.source]}</p>
        )}
        {row.ship && (
          <div className={`rounded-xl px-4 py-3 ${row.ship.state === "delivered" ? "bg-success-tint" : row.ship.state === "failed" ? "bg-rose-500/10" : "ob-soft"}`}>
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted">{o.shipTitle}<SpeedBadge level={row.ship.level} lang={lang} /></p>
            <p className={`mt-1 text-sm font-semibold ${row.ship.state === "delivered" ? "text-success" : row.ship.state === "failed" ? "text-rose-700" : ""}`}>
              {o.shipStates[row.ship.state]}
              {row.ship.at ? <span className="ms-2 text-xs font-normal text-muted">{dateOf(row.ship.at, true)}</span> : null}
            </p>
            {row.ship.note && <p dir="auto" className="mt-1 text-sm">{o.shipWhy}: {row.ship.note}</p>}
          </div>
        )}
        {row.note && (
          <div className="ob-soft px-4 py-3">
            <p className="text-xs text-muted">{o.note}</p>
            <p dir="auto" className="mt-1 whitespace-pre-line text-sm">{row.note}</p>
          </div>
        )}
        {/* the customer's note for the courier (a delivered order only), apart from his note to the store */}
        {row.deliveryNote && row.fulfil !== "pickup" && (
          <div className="ob-soft px-4 py-3">
            <p className="text-xs text-muted">{o.deliveryNote}</p>
            <p dir="auto" className="mt-1 whitespace-pre-line text-sm">{row.deliveryNote}</p>
          </div>
        )}
        {/* a return the merchant opens for the customer (OrderReturnOpen.tsx): any delivered order with products */}
        {!tour && row.status === "delivered" && !!row.items?.length && (row.serverId || row.channel === 0) && platform.order_returns.on && (
          <OrderReturnOpen lang={lang} source={row.serverId ? "store" : "hand"} number={row.id} onOpened={() => toast(returnsCopy[lang].opened, returnsCopy[lang].openedHint)} />
        )}
        <div className="max-w-xs">
          <label htmlFor="o-status" className="mb-1.5 block text-xs font-semibold text-[var(--o-muted)]">{o.changeStatus}</label>
          <select id="o-status" value={row.status} onChange={(e) => askMove(row, e.target.value as StatusKey)} className="ob-field">
            {choices.map((k) => <option key={k} value={k}>{o.statuses[k]}</option>)}
          </select>
        </div>
        {notice?.key === keyOf(row) && <p role={notice.warn ? "status" : "alert"} className={`text-sm ${notice.warn ? "text-amber-700" : "text-rose-600"}`}>{notice.text}</p>}
        {/* an order from his public store stays on the server: it is cancelled, not deleted. One of his own that was ever
            a sale stays too (R31): Delete is off, with why */}
        {!row.serverId && !row.deletedWhy && (() => {
          const why = deleteBlock(row);
          const whyText = why === "sold" ? o.deleteSold : why === "checking" ? o.deleteChecking : why === "failed" ? o.deleteCheckFailed : "";
          return (
            <div>
              <button type="button" onClick={() => setConfirmDelete(true)} disabled={!!why} aria-describedby={why ? "o-delete-why" : undefined} className="rounded-lg border border-rose-500/50 px-4 py-2 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent">{o.delete}</button>
              {whyText && <p id="o-delete-why" className="mt-1.5 text-xs text-muted">{whyText}</p>}
            </div>
          );
        })()}
      </div>
    );
  }
}
