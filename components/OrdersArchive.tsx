"use client";

/* «الأرشيف»: the delivered orders the merchant is done with (/orders/archive). The owner's mock-up of 13 Dec 2026
   (redesign/work-in-progress-dashboard-diwan.html V.archive): a search and «تصفية» (OrderFilter.tsx), the archived orders as cards, each opening its panel or going
   back to the board. Archiving only hides an order from the board: it stays a delivered order for the home page and
   Reports. An order he deleted is kept here too, with his reason on it (components/orderArchive.ts, server/storeOrders.ts). Diwan can
   switch the archive off (platform setting order_archive): then the page says so and the server refuses every change. */

import { useEffect, useMemo, useState } from "react";
import { merchantCall } from "./merchantApi";
import Link from "next/link";
import { brandName } from "./content";
import { jordanDaysAgo, dateText } from "./jordanTime";
import { PIC_SIZES } from "./picture";
import { noPhotoHue, ProductPhoto } from "./storefront/NoPhoto";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { usePageTitle } from "./pageTitle";
import { boardCopy, ordersCopy, piecesText, orderStatusName } from "./ordersContent";
import { useOrderFilter } from "./OrderFilter";
import { archiveHits, inArchive, type ArchiveSetting } from "./orderArchive";
import { orderMatches, type Order } from "./records";
import { serverMode } from "./notifications";
import { serverRows } from "./useStoreOrders";
import { usePublicSettings } from "./platformPublic";
import { OrderInvoice } from "./InvoiceSheet";
import { Skeleton } from "./Skeleton";
import { ConfirmMove, IC, Money, OrderPanel, StagePill, Toasts, TwoTone, keyOf, piecesOf, placeOf, useToasts, type ConfirmAsk, type Row } from "./OrderBoard";
import { PayReceived, orderNow, sendPaid } from "./OrderPaid";
import { whyRefused } from "./whyRefused";
import { shortText } from "./orderStock";
import { changedOutside } from "./store/memory";
import "./orders.css";
import { EmptyState } from "./dash/EmptyState";
import { reload as reloadKinds, send, useKind } from "./store/memory";
import { ownArchive } from "./store/ownOrders";
import { notKept } from "./store/words";

type Setting = ArchiveSetting & { chosen?: number | null };

export function OrdersArchive() {
  const { lang } = usePrefs();
  const o = ordersCopy[lang];
  const b = boardCopy[lang];
  const platform = usePublicSettings();
  usePageTitle(`${brandName(lang)} | ${b.archiveTitle}`);

  /* the store's archive as the server has it (GET /api/orders?view=archive); in the tour, Diwan's default */
  const [server, setServer] = useState<Setting | null>(null);
  const setting: Setting = server ?? platform.order_archive;
  const [rows, setRows] = useState<Row[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [listState, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [more, setMore] = useState(false);
  /* the orders he keeps himself */
  const own = useKind("orders");
  const local = own.shown;
  const states = [listState, own.state];
  const state = states.includes("failed") ? "failed" : states.includes("loading") ? "loading" : "ready";
  const [q, setQ] = useState("");
  /* the server's matches for the search among every archived store order (not only the pages loaded): the words they are
     for, the pages of them brought so far and where the next one starts; `failed`: the last page asked for did not come */
  const [found, setFound] = useState<{ text: string; rows: Row[]; next: string | null; failed?: boolean } | null>(null);
  const [moreFound, setMoreFound] = useState(false);
  /* «أعد المحاولة» after a search that did not come */
  const [again, setAgain] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [ask, setAsk] = useState<ConfirmAsk | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [toasts, toast] = useToasts();

  const load = async (before: string | null = null) => {
    if (!serverMode()) {
      setState("ready");
      return true;
    }
    const r = await fetch(`/api/orders?view=archive${before ? `&before=${encodeURIComponent(before)}` : ""}`, { credentials: "same-origin", cache: "no-store" }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as { orders?: unknown; next?: unknown; archive?: Setting } | null) : null;
    if (!j) {
      if (!before) setState((s) => (s === "ready" ? s : "failed"));
      return false;
    }
    const got = serverRows(j.orders);
    setRows((list) => (before ? [...list, ...got.filter((x) => !list.some((y) => y.serverId === x.serverId))] : got));
    setNext(typeof j.next === "string" ? j.next : null);
    if (j.archive && typeof j.archive.on === "boolean") setServer(j.archive);
    setState("ready");
    return true;
  };
  useEffect(() => void load(), []);

  /* a search while not every archived store order is loaded: the server finds them (a moment after the last key) */
  const part = !!next && serverMode();
  const search = async (text: string, before: string | null, signal?: AbortSignal) => {
    const r = await fetch(`/api/orders?view=archive&q=${encodeURIComponent(text.slice(0, 60))}${before ? `&before=${encodeURIComponent(before)}` : ""}`, { credentials: "same-origin", cache: "no-store", signal }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as { orders?: unknown; next?: unknown } | null) : null;
    if (signal?.aborted) return;
    setFound((f) => {
      /* another search since: its own answer decides */
      if (before && f?.text !== text) return f;
      const had = before && f ? f.rows : [];
      if (!j) return { text, rows: had, next: before, failed: true };
      const got = serverRows(j.orders);
      return { text, rows: [...had, ...got.filter((x) => !had.some((y) => y.serverId === x.serverId))], next: typeof j.next === "string" ? j.next : null };
    });
  };
  useEffect(() => {
    const text = q.trim();
    if (!text || !part) return setFound(null);
    const req = new AbortController();
    const t = window.setTimeout(() => void search(text, null, req.signal), 350);
    return () => {
      window.clearTimeout(t);
      req.abort();
    };
  }, [q, part, again]);

  const archivedLocal = useMemo(() => local.filter((x) => inArchive(x, setting)), [local, setting]);
  const all: Row[] = useMemo(() => [...archivedLocal, ...rows].sort((a, z) => z.created - a.created), [archivedLocal, rows]);
  const text = q.trim();
  /* the answer for the words in the box now (an older one is never shown for them) */
  const hits = found && found.text === text ? found : null;
  const searching = !!text && part && !hits;
  const searched = text ? archiveHits(all.filter((x) => orderMatches(x, text)), hits?.rows ?? []) : all;
  /* «تصفية» counts every archived order: while it is open or on, the pages not loaded yet are brought one after another
     (a page that did not come stops it, with a way to try again) */
  const [restFailed, setRestFailed] = useState(false);
  const filterBox = useOrderFilter(lang, all, { archive: true, note: next && !restFailed ? o.loadingMore : undefined });
  const filtering = filterBox.open || filterBox.n > 0;
  useEffect(() => {
    if (!filtering || !next || more || restFailed) return;
    setMore(true);
    void load(next).then((ok) => setRestFailed(!ok)).finally(() => setMore(false));
  }, [filtering, next, more, restFailed]);
  const list = searched.filter(filterBox.match);
  const byMonth = new Map<string, Row[]>();
  for (const x of list) {
    const m = dateText(x.created, lang, "month");
    byMonth.set(m, [...(byMonth.get(m) ?? []), x]);
  }
  const months = [...byMonth];
  const current = [...all, ...(found?.rows ?? [])].find((x) => keyOf(x) === selected) ?? null;

  /* «إعادة إلى اللوحة»: back on the board in its own status (Delivered, or the orders list under Cancelled or
     Refunded); nothing else in the order changes, and the customer is told nothing. His archive time counts again from
     now, so it does not leave again at once. */
  const putBack = async (row: Row) => {
    if (row.serverId) {
      const r = await merchantCall("/api/orders/archive", "POST", { ids: [row.serverId], archived: false });
      if (r?.status !== 200) return toast(whyRefused(lang, r) || o.statusFailed, "", true);
      setRows((l) => l.filter((x) => x.serverId !== row.serverId));
      setFound((f) => f && { ...f, rows: f.rows.filter((x) => x.serverId !== row.serverId) });
      const now = serverRows(r.data.stayed)[0];
      if (now) {
        if (selected === keyOf(row)) setSelected(null);
        return toast(b.backAlready.replace("{n}", String(row.id)).replace("{status}", o.statuses[now.status]), "", true);
      }
    } else {
      const now = Date.now();
      const r = await send([{ op: "archive", kind: "orders", id: String(row.id), ids: [row.id], on: false }], {
        show: (l) => (l as Order[]).map((x) => (x.id === row.id ? (ownArchive(x, false, setting, now) ?? x) : x)) as never,
      });
      if (r.result === "changed") {
        /* put back already, or moved: said with where it is now */
        const status = r.items?.orders?.[0]?.value?.status ?? row.status;
        if (selected === keyOf(row)) setSelected(null);
        return toast(b.backAlready.replace("{n}", String(row.id)).replace("{status}", o.statuses[status]), "", true);
      }
      if (r.result !== "ok") return toast(r.result === "offline" ? notKept[lang].offline : o.statusFailed, "", true);
    }
    if (selected === keyOf(row)) setSelected(null);
    toast(b.backDone.replace("{n}", String(row.id)), row.status === "delivered" ? b.backDoneHint : b.backDoneHintIn(o.statuses[row.status]));
  };
  const askBack = (row: Row) =>
    setAsk({
      title: b.backTitle,
      number: row.id,
      customer: row.customer,
      from: { status: "archive", label: b.archive },
      to: { status: row.status, label: o.statuses[row.status] },
      note: row.status === "delivered" ? b.backNote : b.backNoteIn(o.statuses[row.status]),
      mail: false,
      yes: b.backYes,
      onYes: () => void putBack(row),
    });

  /* «تم استلام الدفع»: the customer of a delivered card or CliQ order paid after it left the board */
  const markPaid = async (row: Row) => {
    if (!row.serverId) return;
    const r = await sendPaid(row.serverId, lang);
    /* the order as it is now; one no longer in the archive leaves the list */
    const take = (to: (x: Row) => Row | null) => {
      const one = (x: Row) => (x.serverId === row.serverId ? to(x) ?? [] : x);
      setRows((l) => l.flatMap(one));
      setFound((f) => f && { ...f, rows: f.rows.flatMap(one) });
    };
    if (r.ok) {
      take((x) => ({ ...x, payment: "paid" }));
      if (r.moved) changedOutside(["products"]);
      return;
    }
    if (r.why === "no-stock") return toast(shortText(r.short, lang), "", true);
    if (r.why === "failed") return toast(r.text, "", true);
    toast(o.statusChanged, "", true);
    const got = await orderNow(row);
    if (got) take(() => (got.archived ? got : null));
  };

  /* how long ago it was delivered: «سُلِّم قبل N أيام» from two days on, «سُلِّم قبل قليل» before */
  const days = (x: Row) => jordanDaysAgo(x.doneAt ?? x.archived ?? x.created);

  return (
    <div className="dash min-h-screen bg-page">
      {/* PARITY: the shared top bar's trail reads «الأرشيف» with «الطلبات» kept open (build-shared) */}
      <DashboardBar active="orders" subtabs={[...o.tabs, b.archiveTitle]} subHrefs={["/orders", "/orders/invoices", null]} activeSub={2} />
      <main data-lang-fade className="ob mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {/* PARITY: use <PageHead> */}
        <span className="ob-eyebrow ob-reveal">
          <TwoTone {...IC.orders} size={15} />
          {b.eyebrow}
        </span>
        <div className="ob-head ob-reveal">
          <div>
            <h1 className="flex items-center gap-3">
              {/* the folder opens once as the page does */}
              <TwoTone {...IC.archive} size={38} className="ob-archopen" />
              {b.archiveTitle}
            </h1>
            <p>{b.archiveSub}</p>
          </div>
          <Link href="/orders" className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold transition hover:opacity-70">
            <span aria-hidden>{lang === "ar" ? "→" : "←"}</span> {b.backToOrders}
          </Link>
        </div>

        <div className="ob-reveal">
          {state === "failed" && (
            <p role="alert" className="mb-3 text-sm text-rose-600">
              {o.loadFailed}{" "}
              <button type="button" onClick={() => {
                if (listState === "failed") {
                  setState("loading");
                  void load();
                }
                if (own.state === "failed") void reloadKinds(["orders"]);
              }} className="font-semibold underline">{o.retry}</button>
            </p>
          )}

          {state === "loading" ? (
            <div className="ob-archgrid">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[150px] w-full !rounded-[14px]" />)}</div>
          ) : (
            <>
              {all.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <input className="ob-field ob-archq min-w-0 flex-1" type="search" placeholder={b.archiveSearch} aria-label={b.archiveSearch} value={q} onChange={(e) => setQ(e.target.value)} />
                  {filterBox.button}
                </div>
              )}
              {list.length ? (
                /* by the month they were placed in, newest first */
                months.map(([month, inMonth]) => (
                <section key={month} aria-label={month}>
                <h2 className="ob-archmonth"><span>{month}</span></h2>
                <div className="ob-archgrid">
                  {inMonth.map((x) => (
                    <div
                      key={keyOf(x)}
                      role="button"
                      tabIndex={0}
                      className="ob-card"
                      onClick={() => setSelected(keyOf(x))}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                        e.preventDefault();
                        setSelected(keyOf(x));
                      }}
                    >
                      <div className="row1">
                        <span><bdi dir="ltr">#{x.id}</bdi></span>
                        <StagePill status={x.status} label={orderStatusName(x, lang)} />
                      </div>
                      <div className="who">
                        <div className="min-w-0 flex-1">
                          <b className="nm"><bdi className="cut-end">{x.customer}</bdi></b>
                          <small>{[placeOf(x, lang), piecesText(piecesOf(x), lang)].filter(Boolean).join(" · ")}</small>
                          {x.status === "delivered" && <small>{b.deliveredAgo(days(x))}</small>}
                        </div>
                        {/* what was in it: up to three pictures, fanned out a little when the card is pointed at */}
                        <span className="pics" aria-hidden>
                          {(x.items ?? []).slice(0, 3).map((it, k) => <ProductPhoto key={k} src={it.image} hue={noPhotoHue(it.id)} className="h-12 w-12 rounded-[12px]" sizes={PIC_SIZES.thumb} />)}
                        </span>
                      </div>
                      {x.deletedWhy && <p dir="auto" className="ob-why" title={o.deletedWhy}>{x.deletedWhy}</p>}
                      <div className="row2">
                        {setting.on && (
                          <button
                            type="button"
                            className="ob-back"
                            onClick={(e) => {
                              e.stopPropagation();
                              askBack(x);
                            }}
                          >
                            {b.backBtn}
                          </button>
                        )}
                        <Money n={x.total} lang={lang} />
                      </div>
                    </div>
                  ))}
                </div>
                </section>
                ))
              ) : all.length ? (
                <EmptyState compact live icon={<TwoTone {...IC.archive} size={32} />} hint={searching || (filtering && next && !restFailed) ? o.loadingMore : b.noResults} className="mt-3" />
              ) : (
                <EmptyState
                  icon={<TwoTone {...IC.archive} size={48} />}
                  title={b.archiveEmpty}
                  hint={setting.hours > 0 ? b.archiveEmptyWait(b.archiveWhen(setting.hours).replace(/^بعد |^After /, "")) : b.archiveEmptyManual}
                />
              )}
              {next && filtering && restFailed && (
                <p role="alert" className="mt-4 text-center text-sm text-rose-600">
                  {o.loadFailed}{" "}
                  <button type="button" onClick={() => setRestFailed(false)} className="font-semibold underline">{o.retry}</button>
                </p>
              )}
              {/* a search: the rest of its matches (with «تصفية» on every page is brought above, so nothing is left to ask for) */}
              {hits?.failed && !filtering && (
                <p role="alert" className="mt-4 text-center text-sm text-rose-600">
                  {o.loadFailed}{" "}
                  <button type="button" disabled={moreFound} onClick={() => { if (!hits.next) return setAgain((n) => n + 1); setMoreFound(true); void search(text, hits.next).finally(() => setMoreFound(false)); }} className="font-semibold underline">{o.retry}</button>
                </p>
              )}
              {hits?.next && !hits.failed && !filtering && (
                <div className="mt-4 text-center">
                  <button type="button" className="ob-btn ob-btn--ghost ob-btn--sm" disabled={moreFound} onClick={() => { setMoreFound(true); void search(text, hits.next).finally(() => setMoreFound(false)); }}>
                    {moreFound ? o.loadingMore : o.loadMore}
                  </button>
                </div>
              )}
              {next && !text && !(filtering && restFailed) && (
                <div className="mt-4 text-center">
                  <button type="button" className="ob-btn ob-btn--ghost ob-btn--sm" disabled={more} onClick={() => { setMore(true); void load(next).finally(() => setMore(false)); }}>
                    {more ? o.loadingMore : o.loadMore}
                  </button>
                </div>
              )}
            </>
          )}

          {!setting.on && <p className="ob-archset mt-8 text-sm">{b.archiveOff}</p>}
        </div>
      </main>

      {filterBox.pop}
      {current && (
        <OrderPanel
          row={current}
          lang={lang}
          onClose={() => setSelected(null)}
          payAction={<PayReceived key={keyOf(current)} row={current} lang={lang} onPay={markPaid} />}
          invoice={
            platform.invoice_printing.on && (
              <button type="button" onClick={() => setInvoiceOpen(true)} aria-haspopup="dialog" className="ob-btn ob-btn--ghost">
                {o.invoiceBtn}
              </button>
            )
          }
        />
      )}
      {invoiceOpen && current && <OrderInvoice order={current} lang={lang} onClose={() => setInvoiceOpen(false)} />}
      {ask && <ConfirmMove ask={ask} lang={lang} onClose={() => setAsk(null)} />}
      <Toasts list={toasts} />
    </div>
  );
}
