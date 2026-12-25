"use client";

import { demoActive } from "./demoSandbox";
import { tourVisitStats } from "./demoData";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EmptyState } from "./dash/EmptyState";
import { brandName, content, type Content, type ReportWidget } from "./content";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { type Product } from "./records";
import { onServer } from "./merchantApi";
import { useKind } from "./store/memory";
import { useCartSums } from "./storeCartsSummary";
import { STATUS_KEYS, ordersCopy } from "./ordersContent";
import { PAY_KEYS, customersReport, inventoryReport, ordersReport, paymentsReport, percentChange, previousSpan, rangeSpan, ratePercent, salesFigures, rateChange, sharesOf, type CountedOrder, type RangeKind, type Span } from "./storeNumbers";
import { dateText } from "./jordanTime";
import { useStoreOrders, type StoreOrders } from "./useStoreOrders";
import { usePageTitle } from "./pageTitle";
import { AnimatedNumber, Money, pctDecimals, RefreshButton, type HelpInfo } from "./reportBits";
import { jodText, MERCHANT_MONEY } from "./moneyText";
import { countNum } from "./arCount";
import { reportsCopy } from "./reportsContent";
import { PaymentMark, type PaymentMethod } from "./PaymentMethodIcon";
import { activityData } from "./ReportsActivity";
import { ReportSections } from "./ReportSections";
import { pageFigures } from "./closedMonths";
import { ReportsPanels, type PanelKind } from "./ReportsPanels";
import { cutNote } from "./orderCut";
import { Bars, Delta, HelpTip, MoreButton, NotTrackedPanel, Placeholder, Rate, RealCard, SHORT_LIST, Stat, type HelpKey } from "./reportCards";
import { real } from "./oldReportsWords";
import { VisitorsReport } from "./ReportsVisitors";
import { mulberry32 } from "./mulberry32";

/* The page as it was before the mock-up's (/reports?section=…, which nothing links to any more), with its sections' reports:
   the tour's made-up numbers, or a real store's own. Kept until the owner decides whether to delete it. */

/* ====================================================================
   Data. A brand-new store has no sales, so every figure starts at zero.
   "Sample data" fills the page with made-up numbers so you can see how
   it looks, and each refresh button then draws a fresh set.
   ==================================================================== */

type Figures = { sales: number; discounts: number; cogs: number; shipping: number };

const ZERO: Figures = { sales: 0, discounts: 0, cogs: 0, shipping: 0 };
const RANGE_SCALE = [1, 3.6, 2.4];

/** Amounts with fils (two decimals), so sample figures never look round */
const r2 = (n: number) => Math.round(n * 100) / 100;

function sampleFigures(range: number, seed: number): Figures {
  const rnd = mulberry32(seed * 7919 + range * 101);
  const sales = r2((900 + rnd() * 600) * RANGE_SCALE[range]);
  return {
    sales,
    discounts: r2(sales * (0.04 + rnd() * 0.05)),
    cogs: r2(sales * (0.36 + rnd() * 0.1)),
    shipping: r2(sales * (0.05 + rnd() * 0.03)),
  };
}

function derive(f: Figures) {
  const net = f.sales - f.discounts;
  /* the same costs as a real store's (its "?" names them): Bastah counts no taxes or payment fees */
  const costs = f.cogs + f.shipping;
  return { net, costs, profit: net - costs };
}

/** A repeatable "change vs the previous period" for sample data (0 for real, empty data). */
function change(seed: number, slot: number, sample: boolean): number {
  if (!sample) return 0;
  return Math.round((mulberry32(seed * 31 + slot * 17)() * 30 - 8) * 10) / 10;
}

type AbandonedFigures = { count: number; lost: number; rate: number; recovered: number; reminders: number; top: number[] };

function abandonedFigures(range: number, seed: number, sample: boolean): AbandonedFigures {
  if (!sample) return { count: 0, lost: 0, rate: 0, recovered: 0, reminders: 0, top: Array(10).fill(0) };
  const rnd = mulberry32(seed * 4177 + range * 53 + 9);
  const count = Math.round((120 + rnd() * 80) * RANGE_SCALE[range]);
  const lost = r2(count * (18 + rnd() * 14));
  const reminders = Math.round(count * (0.7 + rnd() * 0.2));
  const rate = Math.round((6 + rnd() * 8) * 10) / 10;
  const recovered = Math.round((count * rate) / 100);
  const top = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(() => Math.round((10 + rnd() * 40) * RANGE_SCALE[range])).sort((x, y) => y - x);
  return { count, lost, rate, recovered, reminders, top };
}


/** In the platform tour, lists of products use the products of the made-up store (empty outside the tour). */
function useTourProducts(): string[] {
  const his = useKind("products").shown;
  return useMemo(() => (demoActive() ? his.filter((p) => !p.deletedAt && !p.hidden).map((p) => p.name).slice(0, 10) : []), [his]);
}

/** The colour of a cost's amount on the overview's cards and rows: a figure where lower is better, so its change badge is
    red when it rises (Delta lowerIsBetter) */
const COST_TONE = "text-rose-500";

/* ====================================================================
   Report pages made from a list of cards (Orders, Customers, Inventory)
   ==================================================================== */

type WidgetData = { value: number; a: number; b: number; rows: number[] };

/** Sample numbers for a card. Real stores start at zero. */
function widgetData(w: ReportWidget, section: number, index: number, range: number, seed: number, sample: boolean): WidgetData {
  const n = w.items?.length ?? 0;
  if (!sample) return { value: 0, a: 0, b: 0, rows: Array(n).fill(0) };
  const rnd = mulberry32(seed * 6151 + section * 131 + index * 17 + range * 7);
  const scale = RANGE_SCALE[range];
  if (w.kind === "stat") {
    const value = w.unit === "decimal" ? Math.round((1.1 + rnd() * 1.2) * 10) / 10 : w.unit === "money" ? Math.round((300 + rnd() * 900) * scale) : Math.round((20 + rnd() * 400) * scale);
    return { value, a: 0, b: 0, rows: [] };
  }
  if (w.kind === "rate") {
    if (w.rateRange) {
      const [lo, hi] = w.rateRange;
      const b = Math.round((60 + rnd() * 240) * scale);
      const a = Math.max(1, Math.round((b * (lo + rnd() * (hi - lo))) / 100));
      return { value: ratePercent(a, b), a, b, rows: [] };
    }
    const a = Math.round((15 + rnd() * 50) * scale);
    const b = Math.round(a * (8 + rnd() * 12));
    return { value: ratePercent(a, b), a, b, rows: [] };
  }
  if (w.kind === "ratelist") {
    /* Each row is its own percentage (for example acceptance per payment method). */
    return { value: 0, a: 0, b: 0, rows: Array.from({ length: n }, () => Math.round((82 + rnd() * 17) * 10) / 10) };
  }
  const rows = Array.from({ length: n }, () => Math.round((8 + rnd() * 60) * scale));
  if (w.kind === "list") rows.sort((x, y) => y - x);
  return { value: 0, a: 0, b: 0, rows };
}

/* The way to pay of each item, in the same order as the items of the widget: shown by its logo (PaymentMethodIcon.tsx) */
const PAY_ITEMS: Record<string, PaymentMethod[]> = { "p-methods": ["card", "cliq", "cash"] };

function GenericReport({
  widgets,
  section,
  range,
  seed,
  sample,
  busy,
  refresh,
  r,
}: {
  widgets: ReportWidget[];
  section: number;
  range: number;
  seed: number;
  sample: boolean;
  busy: Partial<Record<WidgetId, boolean>>;
  refresh: (id: WidgetId) => void;
  r: Content["reports"];
}) {
  /* Each split can be read as percentages or as plain numbers */
  const [numbers, setNumbers] = useState<Record<string, boolean>>({});
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const { lang } = usePrefs();
  const tourProducts = useTourProducts();
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {widgets.map((w, wi) => {
        const items = w.items && tourProducts.length && (w.id === "i-wish" || w.id === "i-req") ? tourProducts : w.items;
        const d = widgetData({ ...w, items }, section, wi, range, seed, sample);
        const collapsed = w.kind === "list" && !!items && items.length > SHORT_LIST && !opened[w.id];
        const tone = w.tone === "bad" ? COST_TONE : w.tone === "good" ? "text-success" : "text-primary";
        const max = Math.max(...d.rows, 1);
        const total = d.rows.reduce((x, y) => x + y, 0);
        const shares = w.kind === "breakdown" ? sharesOf(d.rows, 1) : [];
        const empty = (w.kind === "list" || w.kind === "breakdown" || w.kind === "ratelist") && total === 0;
        const slot = 40 + section * 10 + wi;

        return (
          <section key={w.id} className="flex min-h-[15rem] flex-col rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
            <div className="flex items-start justify-between gap-2">
              <h3 className="flex items-start gap-2 text-sm font-bold">
                <span className="pt-px"><HelpTip info={w} /></span>
                {w.title}
              </h3>
              <div className="flex shrink-0 items-center gap-1">
                {w.kind === "breakdown" && (
                  <div dir="ltr" role="group" className="flex rounded-lg border border-fg/15 p-0.5 text-[11px] font-bold">
                    {([false, true] as const).map((asNum) => (
                      <button key={String(asNum)} type="button" aria-pressed={!!numbers[w.id] === asNum} onClick={() => setNumbers((m) => ({ ...m, [w.id]: asNum }))} className={`rounded-md px-2 py-1 transition ${!!numbers[w.id] === asNum ? "bg-ink text-onink" : "text-muted hover:text-fg"}`}>
                        {asNum ? "123" : "%"}
                      </button>
                    ))}
                  </div>
                )}
                <RefreshButton busy={!!busy[w.id]} onClick={() => refresh(w.id)} label={r.refresh} />
              </div>
            </div>

            <div className={`mt-4 flex flex-1 flex-col transition-opacity duration-300 ${busy[w.id] ? "opacity-40" : ""}`}>
              {w.kind === "stat" && (
                <div className="flex flex-1 flex-col items-center justify-center gap-3">
                  <Delta value={change(seed, slot, sample)} lowerIsBetter={w.tone === "bad"} />
                  <p className={`dk-kpi dk-kpi-lg text-4xl ${tone}`}>
                    {w.unit === "money" ? <Money value={d.value} lang={lang} /> : <span dir="ltr"><AnimatedNumber value={d.value} decimals={w.unit === "decimal" ? 1 : 0} /></span>}
                  </p>
                </div>
              )}

              {w.kind === "rate" && (
                <div className="flex flex-1 flex-col justify-center">
                  <div className="flex items-center justify-between gap-3">
                    <Delta value={change(seed, slot, sample)} lowerIsBetter={w.tone === "bad"} />
                    <p className={`dk-kpi dk-kpi-lg text-4xl ${tone}`}><span dir="ltr"><AnimatedNumber value={d.value} decimals={pctDecimals(d.value)} />%</span></p>
                  </div>
                  <div className="mt-4 h-3 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuenow={d.value} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${Math.min(d.value, 100)}%` }} />
                  </div>
                  <ul className="mt-5 space-y-3 text-sm">
                    {[w.items?.[0], w.items?.[1]].map((label, i) => (
                      <li key={i} className="flex items-center justify-between">
                        <span className="text-muted">{label}</span>
                        <span className="font-bold"><AnimatedNumber value={i === 0 ? d.a : d.b} /></span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(w.kind === "list" || w.kind === "breakdown" || w.kind === "ratelist") &&
                (empty ? (
                  <EmptyState compact icon="reports" hint={r.noData} className="flex-1" />
                ) : (
                  <ul className="space-y-4">
                    {items?.map((name, i) => (collapsed && i >= SHORT_LIST ? null : (
                      <li key={name}>
                        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
                          <span className="flex min-w-0 items-center gap-2.5">
                            {PAY_ITEMS[w.id]?.[i] ? <PaymentMark method={PAY_ITEMS[w.id][i]} name={name} /> : <span dir="auto" className="min-w-0 truncate ltr:text-left rtl:text-right">{name}</span>}
                          </span>
                          <span dir="ltr" className="shrink-0 text-muted">
                            {w.kind === "breakdown" ? (numbers[w.id] ? countNum(d.rows[i]) : `${shares[i]}%`) : w.kind === "ratelist" ? `${d.rows[i]}%` : d.rows[i]}
                          </span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-fg/10">
                          <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${w.kind === "ratelist" ? d.rows[i] : (d.rows[i] / (w.kind === "breakdown" ? total : max)) * 100}%` }} />
                        </div>
                      </li>
                    )))}
                  </ul>
                ))}
              {w.kind === "list" && !empty && !!items && items.length > SHORT_LIST && <MoreButton open={!!opened[w.id]} onClick={() => setOpened((m) => ({ ...m, [w.id]: !m[w.id] }))} lang={lang} />}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ====================================================================
   A real store's reports: the same pages, worked out from its own
   orders and products (storeNumbers.ts). What Bastah does not count
   (taxes, payment fees; visits and carts left behind for a store not
   signed in) says so.
   ==================================================================== */

type StoreData = { orders: CountedOrder[]; products: Product[] };

/** A signed-in store's abandoned carts in the range picked (server/storeCarts.ts). The carts themselves, and their
    reminders, are on Marketing > Abandoned carts, which this links to. */
function CartsReport({ range }: { range: number }) {
  const { lang } = usePrefs();
  const w = real[lang];
  const r = content[lang].reports;
  const { sums, failed, reload } = useCartSums(range);
  const [busy, setBusy] = useState<Partial<Record<string, boolean>>>({});
  const refresh = (id: string) => {
    setBusy((b) => ({ ...b, [id]: true }));
    void reload().finally(() => setBusy((b) => ({ ...b, [id]: false })));
  };
  const link = (
    <a href="/marketing/abandoned-carts" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
      {w.cartsOpen}
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
    </a>
  );

  /* the server did not answer (and there are no numbers from before): says so, with a way to ask again */
  if (failed && !sums)
    return (
      <div role="alert" className="flex flex-col items-center rounded-2xl bg-card p-10 text-center shadow-sm ring-1 ring-fg/10">
        <p className="max-w-md text-sm text-rose-600">{w.cartsFailed}</p>
        <button type="button" onClick={() => refresh("rab")} disabled={!!busy.rab} className="mt-4 rounded-xl border border-fg/15 px-4 py-2 text-sm font-semibold transition hover:bg-soft disabled:opacity-60">
          {w.retry}
        </button>
      </div>
    );
  /* still loading: grey blocks stand where the numbers will be, not zeros */
  if (!sums)
    return (
      <div aria-busy="true" className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Placeholder key={i} className="h-60 w-full rounded-2xl" />
        ))}
      </div>
    );
  if (sums.count === 0)
    return (
      <EmptyState icon="carts" title={r.abandoned.empty} action={link} />
    );
  const card = (id: string, info: HelpInfo, body: React.ReactNode) => (
    <RealCard key={id} id={id} info={info} busy={busy} refresh={refresh}>
      {body}
    </RealCard>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {card("rab-count", r.help.abandoned, <Stat><span dir="ltr"><AnimatedNumber value={sums.count} /></span></Stat>)}
        {/* what is still in the carts no order has ended yet */}
        {card("rab-lost", r.help.lostRevenue, <Stat tone="text-rose-500"><Money value={sums.openValue} lang={lang} /></Stat>)}
        {card("rab-rate", r.help.recovery, <Rate value={sums.recovered} tone="text-success" labels={[r.abandoned.rows[0], r.abandoned.cards[0]]} a={sums.recoveredCarts} b={sums.count} />)}
        {card("rab-sent", w.cartsReminders, <Stat><span dir="ltr"><AnimatedNumber value={sums.remindersSent} /></span></Stat>)}
      </div>
      {link}
    </div>
  );
}

function RealReport({ section, range, data, span, prev, busy, refresh, signedIn }: { section: number; range: number; data: StoreData; span: Span; prev: Span; busy: Partial<Record<string, boolean>>; refresh: (id: string) => void; signedIn: boolean }) {
  const { lang } = usePrefs();
  const w = real[lang];
  const r = content[lang].reports;
  const grid = "grid gap-6 md:grid-cols-2 lg:grid-cols-3";
  const money2 = (n: number) => jodText(n, lang, MERCHANT_MONEY);
  const card = (id: string, info: HelpInfo, body: React.ReactNode, wide?: boolean) => (
    <RealCard key={id} id={id} info={info} busy={busy} refresh={refresh} wide={wide}>
      {body}
    </RealCard>
  );

  if (section === 3) return signedIn ? <VisitorsReport productNames={new Map(data.products.map((p) => [p.id, p.name]))} /> : <NotTrackedPanel note={w.visitsNote} />;
  /* abandoned carts are kept only for a signed-in store (server/storeCarts.ts) */
  if (section === 4) return signedIn ? <CartsReport range={range} /> : <NotTrackedPanel note={w.cartsNote} />;

  if (section === 1) {
    const o = ordersReport(data.orders, span);
    const before = ordersReport(data.orders, prev);
    const f = salesFigures(data.orders, data.products, span);
    const fBefore = salesFigures(data.orders, data.products, prev);
    const st = ordersCopy[lang].statuses;
    /* each bar is a Jordan day's first moment, so its name is written in Jordan time */
    const dayName = (t: number) => dateText(t, lang, "dayMonthShort");
    const peak = Math.max(...o.byDay.map((d) => d.orders), 1);
    return (
      <div className={grid}>
        {card("ro-all", w.orders, <Stat delta={percentChange(o.all, before.all)} note={o.test ? w.testPlaced.replace("{n}", countNum(o.test)) : undefined}><span dir="ltr"><AnimatedNumber value={o.all} /></span></Stat>)}
        {card("ro-avg", w.average, <Stat delta={rateChange(f.net, f.orders, fBefore.net, fBefore.orders, 1)}><Money value={f.average} lang={lang} /></Stat>)}
        {card("ro-cancel", w.cancel, <Rate value={o.cancelRate} tone="text-rose-500" labels={w.cancelItems} a={o.byStatus.cancelled} b={o.all} />)}
        {card("ro-status", w.byStatus, <Bars rows={STATUS_KEYS.map((k) => ({ label: st[k], value: o.byStatus[k] }))} />)}
        {card("ro-source", w.bySource, <Bars rows={[{ label: ordersCopy[lang].channels[1], value: o.online }, { label: ordersCopy[lang].channels[0], value: o.manual }]} />)}
        {card("ro-way", w.byWay, <Bars rows={[{ label: w.ways[0], value: o.delivery }, { label: w.ways[1], value: o.pickup }, ...(o.nothing ? [{ label: w.ways[2], value: o.nothing }] : [])]} />)}
        {card(
          "ro-day",
          w.byDay,
          o.all === 0 ? (
            <EmptyState compact icon="trend" hint={r.noData} className="flex-1" />
          ) : (
            <div>
              <div dir="ltr" className="flex h-36 items-end gap-1" role="img" aria-label={w.byDay.title}>
                {o.byDay.map((d) => (
                  <span
                    key={d.day}
                    title={`${dayName(d.day)}: ${countNum(d.orders)} · ${money2(d.sales)}`}
                    className={`flex-1 rounded-sm transition-all duration-500 ${d.orders ? "bg-brand" : "bg-lavender-tint"}`}
                    style={{ height: `${d.orders ? Math.max((d.orders / peak) * 100, 8) : 4}%` }}
                  />
                ))}
              </div>
              <div dir="ltr" className="mt-1.5 flex justify-between text-[11px] text-muted">
                <span>{dayName(o.byDay[0].day)}</span>
                <span>{dayName(o.byDay[o.byDay.length - 1].day)}</span>
              </div>
            </div>
          ),
          true,
        )}
      </div>
    );
  }

  if (section === 2) {
    const c = customersReport(data.orders, span);
    const before = customersReport(data.orders, prev);
    const rate = ratePercent(c.repeat, c.customers);
    return (
      <div className={grid}>
        {card("rc-all", w.customers, <Stat delta={percentChange(c.customers, before.customers)} note={c.unknown ? w.noContact.replace("{n}", countNum(c.unknown)) : undefined}><span dir="ltr"><AnimatedNumber value={c.customers} /></span></Stat>)}
        {card("rc-new", w.newCustomers, <Stat delta={percentChange(c.newCustomers, before.newCustomers)} tone="text-success"><span dir="ltr"><AnimatedNumber value={c.newCustomers} /></span></Stat>)}
        {card("rc-return", w.returning, <Rate value={rate} tone="text-success" labels={w.returningItems} a={c.repeat} b={c.customers} />)}
        {card("rc-top", w.top, <Bars rows={c.top.map((x) => ({ label: x.name, value: x.orders, shown: `${w.ordersN(x.orders)} · ${money2(x.spent)}` }))} />, true)}
      </div>
    );
  }

  if (section === 5) {
    const p = paymentsReport(data.orders, span);
    const known = p.card.count + p.cliq.count + p.cash.count;
    const online = p.card.count + p.cliq.count;
    const keys = PAY_KEYS.filter((k) => k !== "none" || p.none.count > 0);
    return (
      <div className={grid}>
        {card("rp-methods", w.methods, <Bars rows={keys.map((k) => ({ label: w.pays[k], value: p[k].count, shown: `${countNum(p[k].count)} · ${money2(p[k].sum)}`, pay: k === "none" ? undefined : k }))} />, false)}
        {card("rp-online", w.electronic, <Rate value={ratePercent(online, known)} tone="text-success" labels={w.electronicItems} a={online} b={known} />)}
      </div>
    );
  }

  /* section 6: inventory */
  const inv = inventoryReport(data.products, data.orders, span);
  const before = inventoryReport(data.products, data.orders, prev);
  return (
    <div className={grid}>
      {card("ri-products", w.products, <Stat><span dir="ltr"><AnimatedNumber value={inv.products} /></span></Stat>)}
      {card("ri-stock", w.stock, <Stat note={inv.unlimited ? w.unlimited.replace("{n}", countNum(inv.unlimited)) : undefined}><span dir="ltr"><AnimatedNumber value={inv.stock} /></span></Stat>)}
      {card("ri-sold", w.sold, <Stat delta={percentChange(inv.sold, before.sold)}><span dir="ltr"><AnimatedNumber value={inv.sold} /></span></Stat>)}
      {card("ri-avail", w.availability, <Bars rows={w.availItems.map((label, i) => ({ label, value: [inv.inStock, inv.low, inv.out][i] }))} />)}
      {card("ri-best", w.best, <Bars rows={inv.topSold.map((x) => ({ label: x.name, value: x.qty }))} />)}
      {card(
        "ri-restock",
        w.restock,
        inv.lowList.length ? (
          <ul className="space-y-3 text-sm">
            {inv.lowList.map((x, i) => (
              <li key={`${x.name}-${i}`} className="flex items-center justify-between gap-3">
                <a href="/products" dir="auto" className="min-w-0 truncate ltr:text-left rtl:text-right font-semibold hover:text-primary hover:underline">{x.name}</a>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${x.quantity === 0 ? "bg-rose-500/15 text-rose-600" : "bg-amber-500/15 text-amber-700"}`}>{w.left(x.quantity, x.lowAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact icon="products" hint={r.noData} className="flex-1" />
        ),
      )}
    </div>
  );
}

/* The older Reports view's Summary (/reports?section=…): the report sections' Summary over its own period, worked out
   now from the store's orders (that view keeps its own periods) */
function OldSummary({ lang, orders, products, span, prev, period, at }: { lang: "ar" | "en"; orders: StoreOrders["orders"]; products: Product[]; span: Span; prev: Span; period: number; at: Date }) {
  const f = useMemo(
    () => ({ figures: pageFigures(orders, products, span, null), prev: pageFigures(orders, products, prev, null) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, products, span.from, span.to, prev.from, prev.to],
  );
  return <ReportSections lang={lang} tab="summary" figures={f.figures} prev={f.prev} products={products} period={period} activity={activityData([], null, null, at)} activityOn={false} />;
}

/* ====================================================================
   Page
   ==================================================================== */

type WidgetId = string;

/* The page as it was before the mock-up's: a side menu of sections, the profit cards and the summary (the tour's made-up
   numbers, or a real store's section report) */
export function SectionReports() {
  const setup = useKind("setup").value;
  const { lang } = usePrefs();
  const r = content[lang].reports;

  const [range, setRange] = useState(0);
  const [sample, setSample] = useState(false);
  /* In the platform tour the page already shows its made-up numbers, so there is no switch */
  const [tour, setTour] = useState(false);
  const [seed, setSeed] = useState(1);
  const [section, setSection] = useState(0);
  /* «إدارة التقارير» / «إنشاء تقرير» (the tour shows them; the same side panels as the Reports page) */
  const [panel, setPanel] = useState<PanelKind>(null);

  /* /reports?section=abandoned opens the abandoned carts report straight away */
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("section") === "abandoned") setSection(4);
  }, []);
  const [busy, setBusy] = useState<Partial<Record<WidgetId, boolean>>>({});
  /* a signed-in store outside the tour: its visitors are counted on the server */
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(onServer()), []);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  /* A real store's orders (his browser's and, signed in, the ones customers placed on his store: the same list the
     Orders page shows) and products, read when the page opens, every minute, when he comes back to the tab and by each
     refresh button (useStoreOrders.ts, shared with the home page) */
  const data = useStoreOrders();
  const reloadOrders = data.reload;

  usePageTitle(`${brandName(lang)} | ${r.menu[0]}`);

  useEffect(() => {
    if (demoActive()) {
      setSample(true);
      setTour(true);
    }
    setUpdatedAt(new Date());
  }, []);

  const figures = sample ? sampleFigures(range, seed) : ZERO;
  const { net, costs, profit } = derive(figures);

  /* Each refresh button reloads its widget: it spins, then new numbers arrive (the tour draws new sample ones, a real
     store reads its orders and products again) */
  const refresh = useCallback((id: WidgetId) => {
    setBusy((b) => ({ ...b, [id]: true }));
    if (!demoActive()) {
      void reloadOrders().finally(() => {
        setUpdatedAt(new Date());
        setBusy((b) => ({ ...b, [id]: false }));
      });
      return;
    }
    window.setTimeout(() => {
      setSeed((s) => s + 1);
      setUpdatedAt(new Date());
      setBusy((b) => ({ ...b, [id]: false }));
    }, 900);
  }, [reloadOrders]);

  /* A real store's sales, and the same days just before to compare with (storeNumbers.ts) */
  /* a real store's "now" moves on with each read of its orders (every minute), so a page left open past midnight follows
     into the new day, like the home page */
  const at = (!sample && data.at) || updatedAt || new Date();
  const span = rangeSpan(range as RangeKind, at);
  const prevSpan = previousSpan(range as RangeKind, at);
  /* the reports worked out from the orders wait for them (Visitors and abandoned carts don't) */
  const needsOrders = !sample && section !== 3 && section !== 4;
  /* the note when not every store order could be read (components/orderCut.ts) */
  const cutLine = cutNote(data.cutBefore, lang);

  /* the period's first and last Jordan days, written in Jordan time */
  const formatDate = (d: Date) => dateText(d, lang, "dayShort");
  const start = new Date(span.from);
  const end = new Date(span.to - 1);
  const rangeText = `${formatDate(start)} - ${formatDate(end)}`;
  const timeText = updatedAt ? dateText(updatedAt, lang, "timeSeconds") : "";

  /* `delta` is the real store's change from the period before; the tour keeps its repeatable sample one (slot) */
  /* `value` null (a real store's profit when nothing sold has a cost price): no number, a hint instead; `info`: the real
     store's own "?" text; `notes`: lines under the number */
  const cards: { id: WidgetId; help: HelpKey; title: string; value: number | null; slot: number; color: string; badge?: boolean; delta?: number | null; info?: HelpInfo; notes?: string[] }[] = [
    { id: "net", help: "netSales", title: r.cards[0], value: net, slot: 1, color: "text-primary" },
    { id: "sales", help: "totalSales", title: r.cards[1], value: figures.sales, slot: 2, color: "text-primary", badge: true },
    { id: "profit", help: "netProfit", title: r.cards[2], value: profit, slot: 3, color: "text-success" },
    { id: "costs", help: "totalCosts", title: r.cards[3], value: costs, slot: 4, color: COST_TONE },
  ];

  /* `value` null: not known for a real store, and `note` says why instead of a 0 */
  const rows: { help: HelpKey; label: string; value: number | null; tone: string; slot: number; delta?: number | null; note?: string; href?: string; info?: HelpInfo }[] = [
    { help: "totalSales", label: r.rows[0], value: figures.sales, tone: "", slot: 5 },
    { help: "discounts", label: r.rows[1], value: figures.discounts, tone: COST_TONE, slot: 6 },
    { help: "netSales", label: r.rows[2], value: net, tone: "text-success", slot: 7 },
    { help: "cogs", label: r.rows[3], value: figures.cogs, tone: COST_TONE, slot: 8 },
    { help: "shipping", label: r.rows[4], value: figures.shipping, tone: COST_TONE, slot: 9 },
    { help: "totalCosts", label: r.rows[5], value: costs, tone: COST_TONE, slot: 12 },
    { help: "netProfit", label: r.rows[6], value: profit, tone: "text-success", slot: 13 },
  ];

  const ab = abandonedFigures(range, seed, sample);
  const tourProducts = useTourProducts();
  const productNames = tourProducts.length ? tourProducts : content[lang].dashboard.products.map((p) => p.name);
  const [topOpen, setTopOpen] = useState(false);
  const abTop = Math.max(...ab.top, 1);
  const abCards: { id: WidgetId; help: HelpKey; title: string; node: React.ReactNode; color: string; slot: number; badge?: boolean }[] = [
    { id: "ab1", help: "abandoned", title: r.abandoned.cards[0], node: <AnimatedNumber value={ab.count} />, color: "text-primary", slot: 21, badge: true },
    { id: "ab2", help: "lostRevenue", title: r.abandoned.cards[1], node: <Money value={ab.lost} lang={lang} />, color: COST_TONE, slot: 22 },
    { id: "ab3", help: "recovery", title: r.abandoned.cards[2], node: <span dir="ltr"><AnimatedNumber value={ab.rate} decimals={pctDecimals(ab.rate)} />%</span>, color: "text-success", slot: 23 },
  ];

  const abandonedView = (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-3">
        {abCards.map((card) => (
          <section key={card.id} className="flex min-h-[13rem] flex-col rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
            <div className="flex items-start justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <HelpTip id={card.help} />
                {card.title}
              </h3>
              <div className="flex shrink-0 items-center gap-1">
                <RefreshButton busy={!!busy[card.id]} onClick={() => refresh(card.id)} label={r.refresh} />
              </div>
            </div>
            <div className={`flex flex-1 flex-col items-center justify-center gap-3 transition-opacity duration-300 ${busy[card.id] ? "opacity-40" : ""}`}>
              <Delta value={change(seed, card.slot, sample)} lowerIsBetter={card.color === COST_TONE} />
              <p className={`dk-kpi dk-kpi-lg text-4xl ${card.color}`}>{card.node}</p>
            </div>
          </section>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
          <div className="flex items-start justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <HelpTip id="topProducts" />
              {r.abandoned.cards[3]}
            </h3>
            <RefreshButton busy={!!busy.ab4} onClick={() => refresh("ab4")} label={r.refresh} />
          </div>
          {ab.count === 0 ? (
            <EmptyState compact icon="carts" hint={r.abandoned.empty} className="mt-5" />
          ) : (
            <ul className={`mt-5 space-y-4 transition-opacity duration-300 ${busy.ab4 ? "opacity-40" : ""}`}>
              {productNames.map((name, i) => (!topOpen && i >= SHORT_LIST ? null : (
                <li key={name}>
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>{name}</span>
                    <span dir="ltr" className="text-muted">{ab.top[i]}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-fg/10">
                    <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${(ab.top[i] / abTop) * 100}%` }} />
                  </div>
                </li>
              )))}
            </ul>
          )}
          {ab.count > 0 && productNames.length > SHORT_LIST && <MoreButton open={topOpen} onClick={() => setTopOpen((v) => !v)} lang={lang} />}
        </section>

        <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
          <div className="flex items-start justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <HelpTip id="recovery" />
              {r.abandoned.cards[2]}
            </h3>
            <RefreshButton busy={!!busy.ab5} onClick={() => refresh("ab5")} label={r.refresh} />
          </div>
          <div className={`mt-5 transition-opacity duration-300 ${busy.ab5 ? "opacity-40" : ""}`}>
            <div className="flex items-center justify-between gap-3">
              <Delta value={change(seed, 24, sample)} />
              <p className="dk-kpi dk-kpi-lg text-4xl text-success"><span dir="ltr"><AnimatedNumber value={ab.rate} decimals={pctDecimals(ab.rate)} />%</span></p>
            </div>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuenow={ab.rate} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${Math.min(ab.rate, 100)}%` }} />
            </div>
            <ul className="mt-5 space-y-3 text-sm">
              {[
                { label: r.abandoned.rows[0], value: ab.recovered },
                { label: r.abandoned.rows[1], value: ab.reminders },
              ].map((row) => (
                <li key={row.label} className="flex items-center justify-between">
                  <span className="text-muted">{row.label}</span>
                  <span className="font-bold"><AnimatedNumber value={row.value} /></span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );

  return (
    <div className="dash min-h-screen bg-page">
      {/* The "Reports" subtab (saved reports) has no page yet, so a real store shows only "Store performance";
          the tour keeps its look */}
      <DashboardBar
        active="reports"
        subtabs={tour ? r.menu : r.menu.slice(0, 1)}
        activeSub={0}
      />

      <main data-lang-fade className="mx-auto grid max-w-[1720px] gap-6 px-5 py-8 md:px-10 lg:grid-cols-[15rem_1fr]">
        {/* Sidebar */}
        <aside className="h-fit overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-fg/10">
          <p className="bg-soft px-4 py-3 text-sm font-bold">{r.sidebarTitle}</p>
          <ul className="divide-y divide-fg/10">
            {r.sections.map((name, i) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => setSection(i)}
                  aria-current={section === i}
                  className={`flex w-full items-center gap-2 px-4 py-3 text-start text-sm transition-colors active:bg-fg/[0.14] ${section === i ? "bg-black/[0.07] font-semibold text-fg" : "text-muted hover:bg-fg/[0.05]"}`}
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
          {/* the tour keeps its two buttons here; they open the Reports page's side panels */}
          {tour && (
            <div className="space-y-2 p-4">
              <button type="button" onClick={() => setPanel("create")} className="block w-full rounded-xl bg-ink py-2.5 text-center text-sm font-semibold text-onink transition hover:bg-deep">+ {r.createReport}</button>
              <button type="button" onClick={() => setPanel("manage")} className="block w-full rounded-xl border border-primary/50 py-2.5 text-center text-sm font-semibold text-primary">{r.manage}</button>
            </div>
          )}
        </aside>

        {/* Content */}
        <div className="min-w-0 space-y-6">
          {/* Date and data controls (not on a real store's Visitors report, which has its own fixed periods) */}
          {!(section === 3 && !sample) && <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-fg/10">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={range}
                onChange={(e) => {
                  setRange(Number(e.target.value));
                  setUpdatedAt(new Date());
                }}
                aria-label={rangeText}
                className="h-11 rounded-xl border border-control bg-card px-3 text-sm font-medium outline-none focus:border-primary"
              >
                {r.ranges.map((name, i) => (
                  <option key={name} value={i}>{name}</option>
                ))}
              </select>
              {/* each date kept whole and the range in the page's direction: forcing left to right broke the Arabic dates apart */}
              <span className="text-sm text-muted"><bdi>{formatDate(start)}</bdi> - <bdi>{formatDate(end)}</bdi></span>
            </div>

          </div>}


          {/* not every store order could be read: the same note as the Reports page and the files, for every period (R32) */}
          {needsOrders && data.state === "ready" && cutLine && (
            <p role="status" className="mb-6 rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-900">{cutLine.text}</p>
          )}
          {/* updatedAt is set once the page has read the store's numbers (or chosen the tour's): until then grey blocks,
              not the zeros it starts with, which would read as a store with no sales */}
          {!updatedAt || (needsOrders && data.state === "loading") ? (
            <div aria-busy="true" className="grid gap-6 sm:grid-cols-2">
              <p role="status" className="sr-only">{real[lang].loading}</p>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex min-h-[15rem] flex-col justify-between rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
                  <Placeholder className="h-4 w-1/3" />
                  <Placeholder className="mx-auto h-14 w-1/2" />
                  <span />
                </div>
              ))}
            </div>
          ) : needsOrders && data.state === "failed" ? (
            /* the first read of the orders did not come: says so, with a way to ask again (never zeros) */
            <div role="alert" className="flex flex-col items-center rounded-2xl bg-card p-10 text-center shadow-sm ring-1 ring-fg/10">
              <p className="max-w-md text-sm text-rose-600">{real[lang].failed}</p>
              <button type="button" onClick={() => refresh("summary")} disabled={!!busy.summary} className="mt-4 rounded-xl border border-fg/15 px-4 py-2 text-sm font-semibold transition hover:bg-soft disabled:opacity-60">
                {real[lang].retry}
              </button>
            </div>
          ) : section === 0 && !sample ? (
            /* a real store's summary is the Reports page's own Summary (ReportSections.tsx, sectionNumbers.ts
               summaryFigures): the same rows, refunds, net sales after refunds, sales with unknown cost and estimate
               marks from the same functions, so the two views never disagree (R27) */
            <div className="rp" dir={lang === "ar" ? "rtl" : "ltr"}>
              <OldSummary lang={lang} orders={data.orders} products={data.products} span={span} prev={prevSpan} period={range} at={at} />
            </div>
          ) : section === 0 ? (
            <>
              <div className="grid gap-6 sm:grid-cols-2">
                {cards.map((card) => (
                  <section key={card.id} className="flex min-h-[15rem] flex-col rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-2 text-sm font-bold">
                        {card.info ? <HelpTip info={card.info} /> : <HelpTip id={card.help} />}
                        {card.title}
                      </h3>
                      <div className="flex items-center gap-2">
                        <RefreshButton busy={!!busy[card.id]} onClick={() => refresh(card.id)} label={r.refresh} />
                      </div>
                    </div>
                    <div className={`flex flex-1 flex-col items-center justify-center gap-3 transition-opacity duration-300 ${busy[card.id] ? "opacity-40" : ""}`}>
                      {card.value === null ? (
                        /* nothing sold has a cost price: no profit number (it would be the whole sale), a way to get one */
                        <a href="/products" className="max-w-xs text-center text-sm font-semibold text-primary hover:underline">{reportsCopy[lang].sec.addCosts}</a>
                      ) : (
                        <>
                          <Delta value={card.delta !== undefined ? card.delta : change(seed, card.slot, sample)} lowerIsBetter={card.color === COST_TONE} />
                          <p className={`text-6xl font-bold ${card.color}`}><Money value={card.value} lang={lang} /></p>
                        </>
                      )}
                      {card.notes?.map((n) => <p key={n} dir="auto" className="max-w-xs text-center text-xs text-muted">{n}</p>)}
                    </div>
                  </section>
                ))}
              </div>

              <section className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold">{r.summary}</h3>
                  <div className="flex items-center gap-3">
                    {timeText && <span dir="ltr" className="text-xs text-muted">{r.updated} {timeText}</span>}
                    <RefreshButton busy={!!busy.summary} onClick={() => refresh("summary")} label={r.refresh} />
                  </div>
                </div>
                <ul className={`mt-4 divide-y divide-fg/10 transition-opacity duration-300 ${busy.summary ? "opacity-40" : ""}`}>
                  {rows.map((row) => (
                    <li key={row.label} className="py-3 text-sm">
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 font-semibold">
                          {row.info ? <HelpTip info={row.info} /> : <HelpTip id={row.help} />}
                          {row.label}
                        </span>
                        <span className="flex items-center gap-3">
                          {row.value === null && row.href ? (
                            <a href={row.href} className="min-w-[6.5rem] text-end font-semibold text-primary hover:underline">{row.note}</a>
                          ) : row.value === null ? (
                            <span className="min-w-[6.5rem] text-end font-semibold text-muted">{row.note}</span>
                          ) : (
                            <>
                              <Delta value={row.delta !== undefined ? row.delta : change(seed, row.slot, sample)} lowerIsBetter={row.tone === COST_TONE} />
                              <span className={`min-w-[6.5rem] text-end font-bold ${row.tone}`}><Money value={row.value} lang={lang} /></span>
                            </>
                          )}
                        </span>
                      </div>
                      {row.value !== null && row.note && <p className="mt-1.5 text-xs text-amber-700">{row.note}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : !sample ? (
            <RealReport section={section} range={range} data={data} span={span} prev={prevSpan} busy={busy} refresh={refresh} signedIn={signedIn} />
          ) : section === 4 ? (
            abandonedView
          ) : section === 1 || section === 2 || section === 3 || section === 5 || section === 6 ? (
            <GenericReport
              widgets={r.widgets[section === 1 ? "orders" : section === 2 ? "customers" : section === 3 ? "visits" : section === 5 ? "payments" : "inventory"]}
              section={section}
              range={range}
              seed={seed}
              sample={sample}
              busy={busy}
              refresh={refresh}
              r={r}
            />
          ) : (
            <div className="rounded-2xl bg-soft p-10 text-center font-semibold">{r.soon}</div>
          )}
        </div>
      </main>
      {tour && (
        <ReportsPanels
          open={panel}
          setOpen={setPanel}
          lang={lang}
          inputs={() => ({ lang, orders: data.orders, products: data.products, visits: tourVisitStats(), signedIn: false, tour: true, storeName: setup.name, now: new Date() })}
        />
      )}
    </div>
  );
}
