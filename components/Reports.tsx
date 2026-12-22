"use client";

import Link from "next/link";
import { demoActive } from "./demoSandbox";
import { tourVisitStats } from "./demoData";
import { askPlanHref, FEATURE_NAMES, type PlanId } from "./plans";
import { usePlan } from "./planClient";
import { LockIcon, PlanLock, planLockWords } from "./PlanLock";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { EmptyState } from "./dash/EmptyState";
import { GooeyMenu, Select } from "./dash/Select";
import { brandName, content, type Content, type ReportWidget, dateLocale } from "./content";
import { DashboardBar } from "./DashboardBar";
import { usePrefs } from "./Prefs";
import { cleanProduct, parseList, type Product } from "./records";
import { merchantCall, onServer } from "./merchantApi";
import { loadSetup } from "./setup";
import { storeAddress, storeUrl } from "./siteAddress";
import { useStoreVisits } from "./storeVisits";
import { useCartSums } from "./storeCartsSummary";
import { arCount } from "./undo";
import { sourceNames, type VisitCounts, type VisitStats } from "./visitStats";
import { STATUS_KEYS, ordersCopy } from "./ordersContent";
import {
  PAY_KEYS,
  customersReport,
  inventoryReport,
  ordersReport,
  paymentsReport,
  percentChange,
  periodSpans,
  previousSpan,
  rangeSpan,
  ratePercent,
  salesFigures,
  salesSeries,
  type CountedOrder,
  type PayKey,
  type Period,
  type RangeKind,
  type Span,
} from "./storeNumbers";
import { jordanDayKey, jordanDayStart, jordanParts, JORDAN_TZ } from "./jordanTime";
import { useStoreOrders, type StoreOrders } from "./useStoreOrders";
import { usePageTitle } from "./pageTitle";
import { AnimatedNumber, Change, changeOf, changeTone, InfoTip, Money, mulberry32, pctDecimals, RefreshButton, type HelpInfo } from "./reportBits";
import { merchantMoney } from "./moneyText";
import { usePublicSettings } from "./platformPublic";
import { reportsCopy } from "./reportsContent";
import { activityData, ReportsActivity, Seg } from "./ReportsActivity";
import { ReportSections, SECTION_TABS, type SectionTab } from "./ReportSections";
import { bestSellers, monthEnded, monthOf, monthsOfPeriod, monthsStatus, pageFigures, previousPeriod, periodFigures, SETTLE_MS, type MonthState, type PageFigures } from "./closedMonths";
import { browserSource } from "./tourClosedMonths";
import { ReportsPanels, TwoTone, type PanelKind } from "./ReportsPanels";
import type { ReportInputs } from "./reportFiles";
import { cutNote } from "./orderCut";
import { IC } from "./walletBits";
import "./reports.css";

/* the small pieces the home page and Abandoned carts share with Reports live in reportBits.tsx, so those pages load
   without the rest of this file */
export { AnimatedNumber, Money, mulberry32, pctDecimals, RefreshButton };

/* ====================================================================
   Data. A brand-new store has no sales, so every figure starts at zero.
   "Sample data" fills the page with made-up numbers so you can see how
   it looks, and each refresh button then draws a fresh set.
   ==================================================================== */

type Figures = { sales: number; discounts: number; cogs: number; shipping: number; taxes: number; fees: number };

const ZERO: Figures = { sales: 0, discounts: 0, cogs: 0, shipping: 0, taxes: 0, fees: 0 };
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
    taxes: r2(sales * (0.04 + rnd() * 0.03)),
    fees: r2(sales * (0.02 + rnd() * 0.01)),
  };
}

function derive(f: Figures) {
  const net = f.sales - f.discounts;
  const costs = f.cogs + f.shipping + f.taxes + f.fees;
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


/* ====================================================================
   Small pieces
   ==================================================================== */

/** Counts smoothly from the old value to the new one. */
/** In the platform tour, lists of products use the products of the made-up store (empty outside the tour). */
function useTourProducts(): string[] {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    if (!demoActive()) return;
    try {
      const list = parseList(localStorage.getItem("seen-products"), cleanProduct);
      setNames(list.filter((p) => !p.deletedAt && !p.hidden).map((p) => p.name).slice(0, 10));
    } catch {
      /* the sample names stay */
    }
  }, []);
  return names;
}

/** A button that opens a long list in full, and closes it again. */
function MoreButton({ open, onClick, lang }: { open: boolean; onClick: () => void; lang: "en" | "ar" }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} className="mt-4 text-sm font-semibold text-primary hover:underline">
      {open ? (lang === "ar" ? "عرض أقل" : "Show less") : lang === "ar" ? "عرض المزيد" : "Show more"}
    </button>
  );
}

const SHORT_LIST = 4;

/** A percentage as text, one decimal at most and no trailing .0 */
const pctText = (v: number) => `${Math.round(v * 10) / 10}%`;

/* null: there is nothing earlier to compare with (a real store's first sales), so no percentage is made up */
/** The colour of a cost's amount on the overview's cards and rows: a figure where lower is better, so its change badge is
    red when it rises (Delta lowerIsBetter) */
const COST_TONE = "text-rose-500";

/* `lowerIsBetter`: a cost, where a rise is bad news (reportBits.tsx changeTone) */
function Delta({ value, lowerIsBetter }: { value: number | null; lowerIsBetter?: boolean }) {
  const { lang } = usePrefs();
  if (value === null) {
    const none = real[lang].noCompare;
    return (
      <span title={none} aria-label={none} className="inline-flex items-center rounded-full bg-fg/10 px-2.5 py-0.5 text-[11px] font-bold text-muted">
        —
      </span>
    );
  }
  const good = changeTone(value, lowerIsBetter);
  const tone = good === "good" ? "bg-success-tint text-success" : good === "bad" ? "bg-rose-500/15 text-rose-600" : "bg-fg/10 text-muted";
  return (
    <span dir="ltr" className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>
      {/* no change: just 0%, no arrow pointing up or down */}
      {value !== 0 && <span aria-hidden className={value < 0 ? "rotate-180" : ""}>▲</span>}
      {Math.abs(value)}%
    </span>
  );
}

type HelpKey = keyof (typeof content)["en"]["reports"]["help"];

/** The "?" next to a figure (reportBits.tsx InfoTip): a figure's own words, or the tour's sample page's by key */
function HelpTip({ id, info }: { id?: HelpKey; info?: HelpInfo }) {
  const { lang } = usePrefs();
  return <InfoTip info={info ?? content[lang].reports.help[id as HelpKey]} />;
}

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

/* The logo of each payment method, in the same order as the items of the widget. "cash" is drawn here. */
const PAY_LOGOS: Record<string, string[]> = { "p-methods": ["/logos/visa.png", "/logos/cliq.png", "cash"] };

function PayLogo({ src }: { src: string }) {
  if (src === "cash") {
    /* Bastah's own pictogram for cash on delivery, the same one the main page shows */
    return (
      <span className="grid h-7 w-10 shrink-0 place-items-center rounded-md bg-white text-primary ring-1 ring-fg/10">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <g transform="rotate(-14 14 7)">
            <rect x="8" y="2.5" width="12" height="7.5" rx="1.3" />
            <circle cx="14" cy="6.25" r="1.7" />
          </g>
          <path d="M3 14.5h3l3.4 1.8h4.9c1.2 0 1.8 1.4.8 2.1L13 19.6H9L3 18.2" />
        </svg>
      </span>
    );
  }
  return (
    <span className="grid h-7 w-10 shrink-0 place-items-center overflow-hidden rounded-md bg-white ring-1 ring-fg/10">
      {/* in the dark the tile is dark and the logo white (they are dark letters on clear ground) */}
      <img src={src} alt="" className="h-full w-full object-contain p-0.5" />
    </span>
  );
}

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
                    {w.unit === "money" ? <Money value={d.value} currency={r.currency} /> : <span dir="ltr"><AnimatedNumber value={d.value} decimals={w.unit === "decimal" ? 1 : 0} /></span>}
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
                    <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${Math.min(d.value * 4, 100)}%` }} />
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
                            {PAY_LOGOS[w.id]?.[i] && <PayLogo src={PAY_LOGOS[w.id][i]} />}
                            <span dir="auto" className="min-w-0 truncate ltr:text-left rtl:text-right">{name}</span>
                          </span>
                          <span dir="ltr" className="shrink-0 text-muted">
                            {w.kind === "breakdown" ? (numbers[w.id] ? d.rows[i].toLocaleString("en-US") : pctText((d.rows[i] / total) * 100)) : w.kind === "ratelist" ? `${d.rows[i]}%` : d.rows[i]}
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

const real = {
  en: {
    notTracked: "Not tracked yet",
    /* before the page has read the store's orders and products (the first moment after it opens) */
    loading: "Loading your numbers…",
    noCompare: "No earlier sales to compare with",
    visitsNote: "Visitors are counted for a store that is signed in and open at its link. Your orders, customers and stock are in the other reports.",
    cartsNote: "Abandoned carts are kept for a store that is signed in and open at its link.",
    cartsFailed: "Your abandoned carts couldn't be loaded. Check your connection and try again.",
    cartsOpen: "Open abandoned carts",
    cartsReminders: { title: "Reminders sent", desc: "The reminder emails sent to customers about the carts they left." },
    /* the profit counts only the sold orders whose every cost is known (sectionNumbers.ts profitIn) */
    profitFrom: (n: number, m: number) => `${n} of the ${m} sold orders ${n === 1 ? "has" : "have"} every cost known: the profit is from ${n === 1 ? "it" : "those"} only`,
    /* what counts as a sale (storeNumbers.ts saleState), the same rule as the home page */
    expected: "Orders waiting for delivery: {n} · expected {amount}",
    notCharged: "Open card or CliQ test orders, not counted (nothing was charged): {n}",
    /* every test order placed in the period, whatever its status (ordersReport.test), apart from the open ones above */
    testPlaced: "Test orders placed, not counted (card or CliQ, nothing charged): {n}",
    failed: "Your orders couldn't be loaded. Check your connection and try again.",
    retry: "Try again",
    noTaxNumber: "No tax number for this store",
    orders: { title: "Orders", desc: "Every order placed in the period, whatever its status. Card or CliQ test orders (nothing was charged) are not counted, here or in any report." },
    average: { title: "Average sold order", desc: "The net sales of one sold order on average (products after discounts, without delivery fees).", formula: ["Average sold order", "=", "Net sales", "÷", "Sold orders"] },
    cancel: { title: "Cancellation rate", desc: "The share of the period's orders that were cancelled.", formula: ["Cancellation rate", "=", "Cancelled orders", "÷", "All orders", "×", "100"] },
    cancelItems: ["Cancelled orders", "All orders"],
    byStatus: { title: "Orders by status", desc: "Where the period's orders stood at the end of the period (now, for a period running to today)." },
    bySource: { title: "Orders by source", desc: "Orders placed in your online store, and orders you added yourself." },
    byWay: { title: "Delivery or pickup", desc: "How the period's orders reach your customers." },
    ways: ["Delivered", "Picked up from the store"],
    byDay: { title: "Orders by day", desc: "How many orders came in each day of the period." },
    customers: { title: "Customers", desc: "Different customers who bought in the period, told apart by phone number or email. An order cancelled before it became a sale, and test orders, aren't counted; an order refunded or cancelled after it was sold stays on its sale day, and its refund shows under Refunds on the refund day." },
    newCustomers: { title: "New customers", desc: "Customers whose first purchase from your store is in this period." },
    returning: { title: "Returning customer rate", desc: "The share of the period's customers who bought more than once in it.", formula: ["Returning rate", "=", "Returning customers", "÷", "All customers", "×", "100"] },
    returningItems: ["Returning customers", "All customers"],
    top: { title: "Customers with the most orders", desc: "Your most loyal customers in the period, ranked by number of orders." },
    ordersN: (n: number) => (n === 1 ? "1 order" : `${n} orders`),
    noContact: "Orders with no phone or email: {n}. They are not counted as customers.",
    methods: { title: "Payment methods used", desc: "How the period's orders were paid, or will be paid on delivery, by number of orders and amount. Received counts on the day of the sale (cash: on delivery; card or CliQ: when you mark the payment received; an order you added: once it is past New), still to collect on the day placed. An order cancelled before it became a sale, and test orders, aren't counted; an order refunded or cancelled after it was sold stays on its sale day, and its refund shows under Refunds on the refund day." },
    pays: { card: "Card", cliq: "CliQ", cash: "Cash (on delivery or pickup)", none: "Not recorded (added by hand)" },
    electronic: { title: "Share of electronic payments", desc: "Orders paid by card or CliQ, out of the orders whose way of paying is known." },
    electronicItems: ["Electronic payments", "Payments with a known method"],
    products: { title: "Products", desc: "Products in your store, hidden ones too (not the ones in the bin)." },
    stock: { title: "Units in stock", desc: "All the units you have, over the products with a counted stock." },
    unlimited: "+ {n} with no stock limit",
    sold: { title: "Units sold", desc: "Units sold in the period, on the day each order became a sale. An order cancelled before it became a sale, and test orders, aren't counted; an order refunded or cancelled after it was sold stays on its sale day, and its refund shows under Refunds on the refund day." },
    availability: { title: "Stock availability by product", desc: "Products in stock, running low (at or under their own low stock amount) and sold out. Products with no stock limit count as in stock." },
    availItems: ["In stock", "Low stock", "Out of stock"],
    best: { title: "Best sellers", desc: "The products that sold the most units in the period." },
    restock: { title: "To restock", desc: "Products sold out or running low, fewest left first." },
    left: (n: number, at: number) => `${n} left · low at ${at}`,
  },
  ar: {
    notTracked: "لا يُتتبّع بعد",
    loading: "جارٍ تحميل أرقامك…",
    noCompare: "لا توجد مبيعات سابقة للمقارنة",
    visitsNote: "يُحسب الزوار لمتجر مسجّل الدخول ومفتوح على رابطه. طلباتك وعملاؤك ومخزونك في التقارير الأخرى.",
    cartsNote: "تُحفظ السلات المتروكة لمتجر مسجّل الدخول ومفتوح على رابطه.",
    cartsFailed: "تعذّر تحميل السلات المتروكة. تحقق من الاتصال وحاول مرة أخرى.",
    cartsOpen: "فتح السلات المتروكة",
    cartsReminders: { title: "تذكيرات تم إرسالها", desc: "رسائل التذكير التي أُرسلت للعملاء عن السلات التي تركوها." },
    profitFrom: (n: number, m: number) =>
      `${n === 1 ? "طلب واحد" : n === 2 ? "طلبان" : n} من أصل ${arCount(m, { one: "طلب مباع واحد", two: "طلبين مباعين", few: "طلبات مباعة", many: "طلبًا مباعًا" })} ${n === 1 ? "تُعرف تكلفة كل منتجاته" : "تُعرف تكلفة كل منتجاتها"}، والربح ${n === 1 ? "منه" : "منها"} وحده${n === 1 ? "" : "ا"}`,
    expected: "طلبات بانتظار التوصيل: {n} · المتوقَّع {amount}",
    notCharged: "طلبات تجريبية مفتوحة بالبطاقة أو كليك، لا تُحتسب (لم يُخصم أي مبلغ): {n}",
    testPlaced: "طلبات تجريبية وصلت في الفترة، لا تُحتسب (بطاقة أو كليك، لم يُخصم أي مبلغ): {n}",
    failed: "تعذّر تحميل طلباتك. تحقق من الاتصال وحاول مرة أخرى.",
    retry: "حاول مرة أخرى",
    noTaxNumber: "لا يوجد رقم ضريبي لهذا المتجر",
    orders: { title: "الطلبات", desc: "كل الطلبات التي وصلت خلال الفترة، أيًّا كانت حالتها. لا تُحتسب الطلبات التجريبية بالبطاقة أو كليك (لم يُخصم فيها أي مبلغ)، هنا ولا في أي تقرير." },
    average: { title: "متوسط الطلب", desc: "صافي مبيعات الطلب المباع الواحد في المتوسط (المنتجات بعد الخصومات، دون رسوم التوصيل).", formula: ["متوسط الطلب", "=", "صافي المبيعات", "÷", "الطلبات المباعة"] },
    cancel: { title: "معدل الإلغاء", desc: "نسبة الطلبات الملغاة من طلبات الفترة.", formula: ["معدل الإلغاء", "=", "الطلبات الملغاة", "÷", "كل الطلبات", "×", "100"] },
    cancelItems: ["الطلبات الملغاة", "كل الطلبات"],
    byStatus: { title: "الطلبات حسب الحالة", desc: "أين كانت طلبات الفترة في نهاية الفترة (الآن، لفترة تنتهي اليوم)." },
    bySource: { title: "الطلبات حسب المصدر", desc: "طلبات من متجرك الإلكتروني، وطلبات أضفتها بنفسك." },
    byWay: { title: "توصيل أو استلام", desc: "كيف تصل طلبات الفترة إلى عملائك." },
    ways: ["توصيل", "استلام من المتجر"],
    byDay: { title: "الطلبات حسب اليوم", desc: "كم طلبًا وصل في كل يوم من أيام الفترة." },
    customers: { title: "العملاء", desc: "العملاء المختلفون الذين اشتروا خلال الفترة، نميّزهم برقم الهاتف أو البريد. لا تُحسب الطلبات التي أُلغيت قبل أن تصير مبيعة ولا الطلبات التجريبية؛ والطلب الذي استرجعته أو ألغيته بعد بيعه يبقى في يوم بيعه، ويظهر استرجاعه في المرتجعات يوم الاسترجاع." },
    newCustomers: { title: "عملاء جدد", desc: "عملاء كان أول شراء لهم من متجرك في هذه الفترة." },
    returning: { title: "نسبة العملاء العائدين", desc: "نسبة عملاء الفترة الذين اشتروا أكثر من مرة خلالها.", formula: ["نسبة العائدين", "=", "العملاء العائدون", "÷", "كل العملاء", "×", "100"] },
    returningItems: ["العملاء العائدون", "كل العملاء"],
    top: { title: "العملاء الأكثر طلبًا", desc: "أكثر عملائك ولاءً خلال الفترة، مرتّبين حسب عدد الطلبات." },
    ordersN: (n: number) => (n === 1 ? "طلب واحد" : n === 2 ? "طلبان" : n <= 10 ? `${n} طلبات` : `${n} طلبًا`),
    noContact: "طلبات بلا هاتف أو بريد: {n}. لم تُحسب ضمن العملاء.",
    methods: { title: "طرق الدفع المستخدمة", desc: "كيف دُفعت طلبات الفترة أو ستُدفع عند الاستلام، بعدد الطلبات والمبلغ. المستلَم يُحسب يوم البيع (النقد: عند التسليم؛ البطاقة أو كليك: حين تؤكد استلام الدفعة؛ الطلب الذي أضفته: بعد مرحلة «جديد»)، وما زال للتحصيل يوم الطلب. لا تُحسب الطلبات التي أُلغيت قبل أن تصير مبيعة ولا الطلبات التجريبية؛ والطلب الذي استرجعته أو ألغيته بعد بيعه يبقى في يوم بيعه، ويظهر استرجاعه في المرتجعات يوم الاسترجاع." },
    pays: { card: "بطاقة", cliq: "كليك", cash: "نقدًا عند الاستلام", none: "غير مسجّلة (أُضيفت يدويًا)" },
    electronic: { title: "نسبة الدفع الإلكتروني", desc: "الطلبات المدفوعة ببطاقة أو كليك، من الطلبات المعروفة طريقة دفعها." },
    electronicItems: ["مدفوعات إلكترونية", "مدفوعات معروفة الطريقة"],
    products: { title: "المنتجات", desc: "منتجات متجرك، ومنها المخفية (دون التي في سلة المحذوفات)." },
    stock: { title: "القطع في المخزون", desc: "كل القطع المتوفرة لديك، في المنتجات ذات المخزون المعدود." },
    unlimited: "+ {n} بلا حد للمخزون",
    sold: { title: "القطع المباعة", desc: "القطع المباعة خلال الفترة، في يوم صار كل طلب مبيعًا. لا تُحسب الطلبات التي أُلغيت قبل أن تصير مبيعة ولا الطلبات التجريبية؛ والطلب الذي استرجعته أو ألغيته بعد بيعه يبقى في يوم بيعه، ويظهر استرجاعه في المرتجعات يوم الاسترجاع." },
    availability: { title: "توفّر المخزون حسب المنتج", desc: "منتجات متوفرة، وأخرى قاربت على النفاد (عند حد المخزون المنخفض لكل منتج أو أقل)، وأخرى نفدت. المنتجات بلا حد للمخزون تُحسب متوفرة." },
    availItems: ["متوفر", "مخزون منخفض", "نفد"],
    best: { title: "الأكثر مبيعًا", desc: "المنتجات التي بيع منها أكبر عدد من القطع خلال الفترة." },
    restock: { title: "لإعادة التخزين", desc: "منتجات نفدت أو قاربت على النفاد، الأقل أولًا." },
    left: (n: number, at: number) => `باقٍ ${n} · الحد ${at}`,
  },
};

const panel = "flex min-h-[15rem] flex-col rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10";

/** One card of a real report: its "?" and title, its refresh button, and what it shows. */
function RealCard({ id, info, busy, refresh, wide, children }: { id: string; info: HelpInfo; busy: Partial<Record<string, boolean>>; refresh: (id: string) => void; wide?: boolean; children: React.ReactNode }) {
  const { lang } = usePrefs();
  return (
    <section className={`${panel} ${wide ? "md:col-span-2 lg:col-span-3" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex items-start gap-2 text-sm font-bold">
          <span className="pt-px"><HelpTip info={info} /></span>
          {info.title}
        </h3>
        <RefreshButton busy={!!busy[id]} onClick={() => refresh(id)} label={content[lang].reports.refresh} />
      </div>
      <div className={`mt-4 flex flex-1 flex-col transition-opacity duration-300 ${busy[id] ? "opacity-40" : ""}`}>{children}</div>
    </section>
  );
}

function Stat({ delta, tone = "text-primary", children, note }: { delta?: number | null; tone?: string; children: React.ReactNode; note?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      {delta !== undefined && <Delta value={delta} />}
      <p className={`dk-kpi dk-kpi-lg text-4xl ${tone}`}>{children}</p>
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  );
}

/** A rate with the two counts it comes from. */
function Rate({ value, tone, labels, a, b }: { value: number; tone: string; labels: string[]; a: number; b: number }) {
  return (
    <div className="flex flex-1 flex-col justify-center">
      <p className={`dk-kpi dk-kpi-lg text-end text-4xl ${tone}`}><span dir="ltr"><AnimatedNumber value={value} decimals={pctDecimals(value)} />%</span></p>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
      <ul className="mt-5 space-y-3 text-sm">
        {[a, b].map((n, i) => (
          <li key={labels[i]} className="flex items-center justify-between">
            <span className="text-muted">{labels[i]}</span>
            <span className="font-bold"><AnimatedNumber value={n} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Rows with a bar each; `shown` is what is written at the end of the row (the count when left out). */
function Bars({ rows, logos }: { rows: { label: string; value: number; shown?: string }[]; logos?: (string | undefined)[] }) {
  const { lang } = usePrefs();
  const [open, setOpen] = useState(false);
  const max = Math.max(...rows.map((x) => x.value), 1);
  if (!rows.some((x) => x.value > 0)) return <EmptyState compact icon="reports" hint={content[lang].reports.noData} className="flex-1" />;
  return (
    <>
      <ul className="space-y-4">
        {rows.map((row, i) =>
          !open && i >= SHORT_LIST ? null : (
            <li key={`${row.label}-${i}`}>
              <div className="flex items-center justify-between gap-3 text-sm font-semibold">
                <span className="flex min-w-0 items-center gap-2.5">
                  {logos?.[i] && <PayLogo src={logos[i] as string} />}
                  <span dir="auto" className="min-w-0 truncate ltr:text-left rtl:text-right">{row.label}</span>
                </span>
                <span dir="ltr" className="shrink-0 text-muted">{row.shown ?? row.value.toLocaleString("en-US")}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-fg/10">
                <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${(row.value / max) * 100}%` }} />
              </div>
            </li>
          ),
        )}
      </ul>
      {rows.length > SHORT_LIST && <MoreButton open={open} onClick={() => setOpen((v) => !v)} lang={lang} />}
    </>
  );
}

/** Nothing to show because Bastah does not count it yet (not a 0, which would look like a fact). */
function NotTrackedPanel({ note }: { note: string }) {
  const { lang } = usePrefs();
  return (
    <EmptyState icon="clock" title={real[lang].notTracked} hint={note} />
  );
}

/* ====================================================================
   Visitors: the people who opened the store at its link, counted by
   Bastah's server (server/storeVisits.ts, GET /api/visits) and read
   again every minute while the page is open.
   ==================================================================== */

const seen = {
  en: {
    tiles: ["Last hour", "Today", "Yesterday", "Last 7 days", "Last 30 days"],
    tileHelp: [
      "People who opened your store in the last 60 minutes.",
      "People who opened your store today, since midnight in Jordan.",
      "People who opened your store yesterday (Jordan time).",
      "The visitors of the last 7 days, today included. Each day's visitors are added up, so someone who came on two days counts twice.",
      "The visitors of the last 30 days, today included. Each day's visitors are added up, so someone who came on two days counts twice.",
    ],
    visitors: "visitors",
    visits: (n: number) => (n === 1 ? "1 visit" : `${n.toLocaleString("en-US")} visits`),
    views: (n: number) => (n === 1 ? "1 page view" : `${n.toLocaleString("en-US")} page views`),
    chart: { title: "Visitors over time", desc: "Different people who opened your store in each hour of the last 24 hours, or each day of the last 30 days." },
    hours: "24 hours",
    days: "30 days",
    sources: { title: "Where visits came from", desc: "The last 30 days. Where people were just before they opened your store: a link shared on an app, a search, or another website. Links opened straight from WhatsApp often don't say where they came from, so they show as direct." },
    products: { title: "Most viewed products", desc: "The product pages opened most in the last 30 days." },
    help: { title: "How visitors are counted", desc: "A visitor is one person on one day (one browser on one network). A visit starts when they open your store, and a new one after 30 minutes without opening anything. A page view is each page they open. Your own visits while signed in, Bastah's staff, search engines and link previews are not counted. Nothing that names a visitor is kept." },
    updated: "Updated",
    emptyTitle: "No visitors yet",
    emptyHint: "When people open your store, you'll see them here within a minute. Share your store's link on WhatsApp, Instagram or wherever your customers are.",
    shareLink: "Your store's link",
    /* the server leaves out the merchant's own visits on purpose (server/storeVisits.ts): a 0 after he opened it says why */
    ownVisits: "Your own visits aren't counted while you're signed in on this browser.",
    /* while the server's answer is on its way, and when it can't be had: never zeros, which would read as "no visitors" */
    loading: "Loading your visitor numbers…",
    failed: "Your visitor numbers couldn't be loaded. Check your connection and try again.",
    retry: "Try again",
  },
  ar: {
    tiles: ["آخر ساعة", "اليوم", "أمس", "آخر 7 أيام", "آخر 30 يومًا"],
    tileHelp: [
      "الأشخاص الذين فتحوا متجرك في آخر 60 دقيقة.",
      "الأشخاص الذين فتحوا متجرك اليوم، منذ منتصف الليل بتوقيت الأردن.",
      "الأشخاص الذين فتحوا متجرك أمس (بتوقيت الأردن).",
      "زوار آخر 7 أيام مع اليوم. تُجمع أعداد زوار كل يوم، فمن جاء في يومين يُحسب مرتين.",
      "زوار آخر 30 يومًا مع اليوم. تُجمع أعداد زوار كل يوم، فمن جاء في يومين يُحسب مرتين.",
    ],
    visitors: "زائر",
    visits: (n: number) => (n === 1 ? "زيارة واحدة" : n === 2 ? "زيارتان" : n >= 3 && n <= 10 ? `${n} زيارات` : `${n.toLocaleString("en-US")} زيارة`),
    views: (n: number) => (n === 1 ? "مشاهدة صفحة واحدة" : `${n.toLocaleString("en-US")} مشاهدة صفحة`),
    chart: { title: "الزوار عبر الوقت", desc: "الأشخاص المختلفون الذين فتحوا متجرك في كل ساعة من آخر 24 ساعة، أو كل يوم من آخر 30 يومًا." },
    hours: "24 ساعة",
    days: "30 يومًا",
    sources: { title: "من أين جاءت الزيارات", desc: "آخر 30 يومًا. أين كان الزوار قبل أن يفتحوا متجرك: رابط في تطبيق، أو بحث، أو موقع آخر. الروابط التي تُفتح من واتساب مباشرة كثيرًا ما لا تذكر مصدرها، فتظهر كزيارات مباشرة." },
    products: { title: "المنتجات الأكثر مشاهدة", desc: "صفحات المنتجات التي فُتحت أكثر في آخر 30 يومًا." },
    help: { title: "كيف يُحسب الزوار", desc: "الزائر شخص واحد في يوم واحد (متصفح واحد على شبكة واحدة). تبدأ الزيارة حين يفتح متجرك، وتبدأ زيارة جديدة بعد 30 دقيقة دون أن يفتح شيئًا. مشاهدة الصفحة هي كل صفحة يفتحها. لا تُحسب زياراتك أنت وأنت مسجّل الدخول، ولا فريق بسطة، ولا محركات البحث ومعاينات الروابط. ولا يُحفظ شيء يدل على هوية الزائر." },
    updated: "آخر تحديث",
    emptyTitle: "لا زوار بعد",
    emptyHint: "حين يفتح الناس متجرك ستراهم هنا خلال دقيقة. شارك رابط متجرك على واتساب أو إنستغرام أو حيث يوجد عملاؤك.",
    shareLink: "رابط متجرك",
    ownVisits: "زياراتك أنت لا تُحتسب وأنت مسجّل الدخول على هذا المتصفح.",
    loading: "جارٍ تحميل أرقام الزوار…",
    failed: "تعذّر تحميل أرقام الزوار. تحقق من الاتصال وحاول مرة أخرى.",
    retry: "حاول مرة أخرى",
  },
};

const NO_VISITS: VisitCounts = { visitors: 0, visits: 0, views: 0 };

/** Three grey rows in place of a list of bars that is still loading */
function ListPlaceholder() {
  return (
    <div className="space-y-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-2">
          <Placeholder className="h-3.5 w-2/5" />
          <Placeholder className="h-2 w-full" />
        </div>
      ))}
    </div>
  );
}

/** A grey block in place of a number or a list that is still loading */
function Placeholder({ className }: { className: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-lg bg-fg/10 motion-reduce:animate-none ${className}`} />;
}

/** No one has opened the store yet: says so, and gives the link to share */
function VisitorsEmpty() {
  const { lang } = usePrefs();
  const v = seen[lang];
  const [slug, setSlug] = useState("");
  useEffect(() => setSlug(loadSetup()?.slug ?? ""), []);
  return (
    <EmptyState
      icon="users"
      title={v.emptyTitle}
      hint={
        <>
          {v.emptyHint}
          <span className="mt-2 block text-xs">{v.ownVisits}</span>
        </>
      }
      action={
        slug ? (
          <p className="text-sm">
            <span className="text-muted">{v.shareLink}: </span>
            <a href={storeUrl(slug)} target="_blank" rel="noopener noreferrer" dir="ltr" className="font-semibold text-primary hover:underline">{storeAddress(slug)}</a>
          </p>
        ) : null
      }
    />
  );
}

/** The Visitors report of a signed-in store: five periods, a chart, where visits came from and the most viewed products */
function VisitorsReport({ productNames }: { productNames: Map<number, string> }) {
  const { lang } = usePrefs();
  const v = seen[lang];
  const r = content[lang].reports;
  const { stats, loaded, reload } = useStoreVisits();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"hours" | "days">("hours");
  const [hover, setHover] = useState<number | null>(null);
  const [at, setAt] = useState<Date | null>(null);
  useEffect(() => {
    if (stats) setAt(new Date());
  }, [stats]);
  const refresh = async () => {
    setBusy(true);
    await reload();
    setBusy(false);
  };

  if (loaded && stats && stats.days30.views === 0 && stats.lastHour.views === 0) return <VisitorsEmpty />;
  /* the server answered nothing usable (and there are no numbers from before): says so, with a way to ask again */
  if (loaded && !stats)
    return (
      <div role="alert" className="flex flex-col items-center rounded-2xl bg-card p-10 text-center shadow-sm ring-1 ring-fg/10">
        <p className="max-w-md text-sm text-rose-600">{v.failed}</p>
        <button type="button" onClick={() => void refresh()} disabled={busy} className="mt-4 rounded-xl border border-fg/15 px-4 py-2 text-sm font-semibold transition hover:bg-soft disabled:opacity-60">
          {v.retry}
        </button>
      </div>
    );
  const s: VisitStats | null = stats;
  /* still loading: grey blocks stand where the numbers will be, not zeros */
  const loading = !s;
  const tiles = [s?.lastHour, s?.today, s?.yesterday, s?.week, s?.days30].map((x) => x ?? NO_VISITS);
  const fading = `transition-opacity duration-300 ${busy ? "opacity-40" : ""}`;

  /* the chart: the last 24 hours by hour, or the last 30 days by day (Jordan time) */
  const hourName = (t: number) => new Intl.DateTimeFormat(dateLocale(lang), { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Amman" }).format(new Date(t));
  const dayName = (d: string) => new Intl.DateTimeFormat(dateLocale(lang), { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  const bars = mode === "hours"
    ? (s?.hours ?? []).map((h) => ({ label: hourName(h.at), visitors: h.visitors, views: h.views }))
    : (s?.days ?? []).map((d) => ({ label: dayName(d.day), visitors: d.visitors, views: d.views }));
  const peak = Math.max(...bars.map((b) => b.visitors), 1);
  const shown = bars[hover ?? bars.length - 1];

  /* products he deleted since are left out */
  const products = (s?.products ?? []).flatMap((p) => {
    const name = productNames.get(p.id);
    return name ? [{ label: name, value: p.views }] : [];
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-fg/10">
        <h3 className="flex items-start gap-2 text-sm font-bold">
          <span className="pt-px"><HelpTip info={v.help} /></span>
          {v.help.title}
        </h3>
        <div className="flex items-center gap-3">
          {loading && <span role="status" className="text-xs text-muted">{v.loading}</span>}
          {at && <span dir="ltr" className="text-xs text-muted">{v.updated} {at.toLocaleTimeString(dateLocale(lang))}</span>}
          <RefreshButton busy={busy} onClick={() => void refresh()} label={r.refresh} />
        </div>
      </div>

      {/* the last hour, today and yesterday on one row, the last 7 and 30 days under them */}
      <div className={`grid gap-6 sm:grid-cols-2 lg:grid-cols-6 ${fading}`}>
        {tiles.map((t, i) => (
          <section key={v.tiles[i]} className={`flex min-h-[11rem] flex-col rounded-2xl bg-card p-5 shadow-sm ring-1 ring-fg/10 ${i < 3 ? "lg:col-span-2" : "lg:col-span-3"} ${i === 4 ? "sm:col-span-2" : ""}`}>
            <h3 className="flex items-start gap-2 text-sm font-bold">
              <span className="pt-px"><HelpTip info={{ title: v.tiles[i], desc: v.tileHelp[i] }} /></span>
              {v.tiles[i]}
            </h3>
            {loading ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2">
                <Placeholder className="h-10 w-20" />
                <Placeholder className="h-3 w-32" />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
                <p className="dk-kpi dk-kpi-lg text-4xl text-primary"><span dir="ltr"><AnimatedNumber value={t.visitors} /></span></p>
                <p className="text-xs font-semibold text-muted">{v.visitors}</p>
                <p className="mt-2 text-xs text-muted">{v.visits(t.visits)} · {v.views(t.views)}</p>
              </div>
            )}
          </section>
        ))}
      </div>

      <section className={`${panel} ${fading}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h3 className="flex items-start gap-2 text-sm font-bold">
            <span className="pt-px"><HelpTip info={v.chart} /></span>
            {v.chart.title}
          </h3>
          <div role="group" className="flex rounded-lg border border-fg/15 p-0.5 text-xs font-semibold">
            {(["hours", "days"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setHover(null); }} className={`rounded-md px-3 py-1.5 transition ${mode === m ? "bg-ink text-onink" : "text-muted hover:text-fg"}`}>
                {m === "hours" ? v.hours : v.days}
              </button>
            ))}
          </div>
        </div>
        {shown && (
          <div className="mt-4 rounded-xl bg-soft px-4 py-3 text-xs" dir="auto">
            <p className="font-bold">{shown.label}</p>
            <p className="mt-1 text-muted"><span className="font-semibold text-fg">{shown.visitors.toLocaleString("en-US")}</span> {v.visitors} · {v.views(shown.views)}</p>
          </div>
        )}
        {loading && <Placeholder className="mt-4 h-36 w-full" />}
        <div dir="ltr" className={`mt-4 flex h-36 items-end gap-1 ${loading ? "hidden" : ""}`} role="img" aria-label={v.chart.title}>
          {bars.map((b, i) => (
            <button
              key={i}
              type="button"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${b.label}: ${b.visitors} ${v.visitors}`}
              className={`flex-1 rounded-sm transition-all duration-500 ${hover === i ? "bg-deep" : b.visitors ? "bg-brand" : "bg-lavender-tint"}`}
              style={{ height: `${b.visitors ? Math.max((b.visitors / peak) * 100, 8) : 4}%` }}
            />
          ))}
        </div>
        {bars.length > 0 && (
          <div dir="ltr" className="mt-1.5 flex justify-between text-[11px] text-muted">
            <span>{bars[0].label}</span>
            <span>{bars[bars.length - 1].label}</span>
          </div>
        )}
      </section>

      <div className={`grid gap-6 lg:grid-cols-2 ${fading}`}>
        <section className={panel}>
          <h3 className="flex items-start gap-2 text-sm font-bold">
            <span className="pt-px"><HelpTip info={v.sources} /></span>
            {v.sources.title}
          </h3>
          <div className="mt-4 flex flex-1 flex-col">
            {loading ? <ListPlaceholder /> : <Bars rows={(s?.sources ?? []).map((x) => ({ label: sourceNames[lang][x.source], value: x.visits, shown: v.visits(x.visits) }))} />}
          </div>
        </section>
        <section className={panel}>
          <h3 className="flex items-start gap-2 text-sm font-bold">
            <span className="pt-px"><HelpTip info={v.products} /></span>
            {v.products.title}
          </h3>
          <div className="mt-4 flex flex-1 flex-col">
            {loading ? <ListPlaceholder /> : <Bars rows={products.map((x) => ({ label: x.label, value: x.value, shown: v.views(x.value) }))} />}
          </div>
        </section>
      </div>
    </div>
  );
}

/** A signed-in store's abandoned carts in the range picked (server/storeCarts.ts). The carts themselves, and their
    reminders, are on Marketing > Abandoned carts, which this links to. */
function CartsReport({ range }: { range: number }) {
  const { lang } = usePrefs();
  const w = real[lang];
  const r = content[lang].reports;
  const cur = r.currency;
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
        {card("rab-lost", r.help.lostRevenue, <Stat tone="text-rose-500"><Money value={sums.openValue} currency={cur} /></Stat>)}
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
  const cur = r.currency;
  const grid = "grid gap-6 md:grid-cols-2 lg:grid-cols-3";
  const money2 = (n: number) => `${merchantMoney(n)} ${cur}`;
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
    const dayName = (t: number) => new Intl.DateTimeFormat(dateLocale(lang), { day: "numeric", month: "short", timeZone: JORDAN_TZ }).format(new Date(t));
    const peak = Math.max(...o.byDay.map((d) => d.orders), 1);
    return (
      <div className={grid}>
        {card("ro-all", w.orders, <Stat delta={percentChange(o.all, before.all)} note={o.test ? w.testPlaced.replace("{n}", String(o.test)) : undefined}><span dir="ltr"><AnimatedNumber value={o.all} /></span></Stat>)}
        {card("ro-avg", w.average, <Stat delta={percentChange(f.average, fBefore.average)}><Money value={f.average} currency={cur} /></Stat>)}
        {card("ro-cancel", w.cancel, <Rate value={o.cancelRate} tone="text-rose-500" labels={w.cancelItems} a={o.byStatus.cancelled} b={o.all} />)}
        {card("ro-status", w.byStatus, <Bars rows={STATUS_KEYS.map((k) => ({ label: st[k], value: o.byStatus[k] }))} />)}
        {card("ro-source", w.bySource, <Bars rows={[{ label: ordersCopy[lang].channels[1], value: o.online }, { label: ordersCopy[lang].channels[0], value: o.manual }]} />)}
        {card("ro-way", w.byWay, <Bars rows={[{ label: w.ways[0], value: o.delivery }, { label: w.ways[1], value: o.pickup }]} />)}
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
                    title={`${dayName(d.day)}: ${d.orders} · ${money2(d.sales)}`}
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
        {card("rc-all", w.customers, <Stat delta={percentChange(c.customers, before.customers)} note={c.unknown ? w.noContact.replace("{n}", String(c.unknown)) : undefined}><span dir="ltr"><AnimatedNumber value={c.customers} /></span></Stat>)}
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
    const logos: Record<string, string | undefined> = { card: "/logos/visa.png", cliq: "/logos/cliq.png", cash: "cash" };
    const keys = PAY_KEYS.filter((k) => k !== "none" || p.none.count > 0);
    return (
      <div className={grid}>
        {card("rp-methods", w.methods, <Bars rows={keys.map((k) => ({ label: w.pays[k], value: p[k].count, shown: `${p[k].count} · ${money2(p[k].sum)}` }))} logos={keys.map((k) => logos[k])} />, false)}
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
      {card("ri-stock", w.stock, <Stat note={inv.unlimited ? w.unlimited.replace("{n}", String(inv.unlimited)) : undefined}><span dir="ltr"><AnimatedNumber value={inv.stock} /></span></Stat>)}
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

/* ====================================================================
   The Reports page (the mock-up's V.reports, wip/heatmap.js and wip/home-products-reports.js section 14): the heading
   with the period, the 4 figures, daily sales, payment methods, «نشاط متجرك» and best sellers, all from the store's
   own orders, products and visits. «إدارة التقارير» / «إنشاء تقرير» open side panels (ReportsPanels.tsx). Styled by
   components/reports.css. The older section reports stay at /reports?section=… (below), and the platform tour keeps
   its made-up page.
   ==================================================================== */


/* The page's icons, two-tone like every Bastah icon (the mock-up's ico + TINT): a Dark line over one pale shape */
const ICON = {
  reports: { d: "M4 9V22M12 2V22M20 16V22", tint: "M10.5 2h3v20h-3Z" },
  trend: { d: "M2 17L8.5 10.5L13.5 15.5L21.4 7.6M16 7H21.5C21.7761 7 22 7.22386 22 7.5V13", tint: "M2 17l6.5-6.5 5 5L21.4 7.6V21H2Z" },
  orders: {
    d: "M4.0572 7H19.9428M15 11C15 12.6569 13.6569 14 12 14C10.3431 14 9 12.6569 9 11M6.1 4.2C6.66656 3.44458 7.55573 3 8.5 3H15.5C16.4443 3 17.3334 3.44458 17.9 4.2L19.8 6.73333C19.9298 6.90643 20 7.11696 20 7.33333V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V7.33333C4 7.11696 4.07018 6.90643 4.2 6.73333L6.1 4.2Z",
    tint: "M6.1 4.2C6.66656 3.44458 7.55573 3 8.5 3H15.5C16.4443 3 17.3334 3.44458 17.9 4.2L19.8 6.73333C19.9298 6.90643 20 7.11696 20 7.33333V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V7.33333C4 7.11696 4.07018 6.90643 4.2 6.73333L6.1 4.2Z",
  },
  eye: { d: "M2 12C3.0523 7.3229 7.206 4 12 4C16.794 4 20.9477 7.3229 22 12C20.9477 16.6771 16.794 20 12 20C7.206 20 3.0523 16.6771 2 12ZM15 12C15 13.6569 13.6569 15 12 15C10.3431 15 9 13.6569 9 12C9 10.3431 10.3431 9 12 9C13.6569 9 15 10.3431 15 12Z", tint: "M2 12c1.05-4.68 5.2-8 10-8s8.95 3.32 10 8c-1.05 4.68-5.2 8-10 8S3.05 16.68 2 12Z" },
  users: { d: "M8 13H10C13.3137 13 16 15.6863 16 19V20C16 20.5523 15.5523 21 15 21H3C2.44772 21 2 20.5523 2 20V19C2 15.6863 4.68629 13 8 13ZM9 3C10.6569 3 12 4.34315 12 6C12 7.65685 10.6569 9 9 9C7.34315 9 6 7.65685 6 6C6 4.34315 7.34315 3 9 3ZM16 3C17.6569 3 19 4.34315 19 6C19 7.65685 17.6569 9 16 9M18.3333 13.4713C20.554 14.409 22 16.589 22 19V20C22 20.5523 21.5523 21 21 21", tint: "M8 13h2a6 6 0 0 1 6 6v1a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-1a6 6 0 0 1 6-6Z" },
  box: { d: "M2.3084 7.0066L12 12M12 12L21.6916 7.0066M12 12L12 22M12.9075 2.2178L20.9075 6.2914C21.5779 6.6328 22 7.3214 22 8.0737L22 15.9263C22 16.6786 21.5779 17.3672 20.9075 17.7086L12.9075 21.7822C12.3373 22.0726 11.6627 22.0726 11.0925 21.7822L3.0925 17.7086C2.4221 17.3672 2 16.6786 2 15.9263L2 8.0737C2 7.3214 2.4221 6.6328 3.0925 6.2914L11.0925 2.2178C11.6627 1.9274 12.3373 1.9274 12.9075 2.2178Z", tint: "M12.9075 2.2178L20.9075 6.2914C21.5779 6.6328 22 7.3214 22 8.0737L22 15.9263C22 16.6786 21.5779 17.3672 20.9075 17.7086L12.9075 21.7822C12.3373 22.0726 11.6627 22.0726 11.0925 21.7822L3.0925 17.7086C2.4221 17.3672 2 16.6786 2 15.9263L2 8.0737C2 7.3214 2.4221 6.6328 3.0925 6.2914L11.0925 2.2178C11.6627 1.9274 12.3373 1.9274 12.9075 2.2178Z" },
} as const;
const Ico = ({ k, size }: { k: keyof typeof ICON; size: number }) => <TwoTone d={ICON[k].d} tint={ICON[k].tint} size={size} />;

/* «المبيعات اليومية»: this month's sales day by day over their shade, last month's dashed behind (the mock-up's
   lineChart), time running left to right in both languages. A pointer or a tap on the chart shows a day's two amounts.
   A picked month, quarter or year (closed months, owner 20 Dec 2026): its own days as they were saved (sectionNumbers
   days) against the period before's, each named for what it is. */
type PickedDays = { cur: { day: number; sales: number }[]; prev: { day: number; sales: number }[]; curName: string; prevName: string };
function DailySales({ orders, now, lang, picked }: { orders: CountedOrder[]; now: Date; lang: "ar" | "en"; picked?: PickedDays | null }) {
  const w = reportsCopy[lang];
  const gradient = useId();
  const [hover, setHover] = useState<number | null>(null);
  /* this Jordan month's net sales day by day, and last month's (any day of it: its 15th) */
  const today = jordanParts(now.getTime());
  const thisMonth = picked ? picked.cur.map((d) => d.sales) : salesSeries(orders, now, "daily").sales;
  const lastMonth = picked ? picked.prev.map((d) => d.sales) : salesSeries(orders, jordanDayStart(today.y, today.m - 1, 15), "daily").sales;
  const curName = picked ? picked.curName : w.thisMonth;
  const prevName = picked ? picked.prevName : w.lastMonth;
  /* this month's line stops at today (a picked period's days end where its figures do) */
  const shown = picked ? thisMonth : thisMonth.slice(0, today.d);
  const n = Math.max(thisMonth.length, lastMonth.length);
  const max = Math.max(...shown, ...lastMonth, 0);
  const W = 600;
  const H = 200;
  const x = (i: number) => (n > 1 ? (i * W) / (n - 1) : 0);
  /* a little room above the top day, so the line never touches the card's edge */
  const y = (v: number) => H - (max > 0 ? (v / max) * H * 0.92 : 0);
  const line = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const p = line(shown);
  const p2 = line(lastMonth);
  const money = (v: number) => `${merchantMoney(v)} ${w.currency}`;
  const dayName = (i: number) => new Intl.DateTimeFormat(dateLocale(lang), { day: "numeric", month: "long", timeZone: JORDAN_TZ }).format(new Date(picked ? (picked.cur[i]?.day ?? 0) : jordanDayStart(today.y, today.m, i + 1)));
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (n - 1));
    setHover(Math.max(0, Math.min(shown.length - 1, i)));
  };
  return (
    <section className="rp-card rp-s8 rp-reveal" style={{ animationDelay: "0.1s" }}>
      <div className="rp-chead">
        <h2>{w.dailySales}</h2>
        <span className="rp-muted rp-legend">
          <span><i aria-hidden />{curName}</span>
          <span className="is-prev"><i aria-hidden />{prevName}</span>
        </span>
      </div>
      {max === 0 ? (
        <EmptyState compact icon={<Ico k="trend" size={32} />} hint={w.noData} className="rp-chartempty" />
      ) : (
        <div className="rp-chartwrap">
          <svg
            className="rp-chart"
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            style={{ direction: "ltr" }}
            role="img"
            aria-label={`${w.dailySales}: ${curName} ${money(shown.reduce((a, b) => a + b, 0))} · ${prevName} ${money(lastMonth.reduce((a, b) => a + b, 0))}`}
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
          >
            <defs>
              <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopOpacity=".28" style={{ stopColor: "rgb(var(--brand))" }} />
                <stop offset="1" stopOpacity="0" style={{ stopColor: "rgb(var(--brand))" }} />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3].map((i) => (
              <line key={i} className="gl" x1="0" x2={W} y1={(i * H) / 3} y2={(i * H) / 3} />
            ))}
            {shown.length > 1 && <path fill={`url(#${gradient})`} d={`${p} L${x(shown.length - 1).toFixed(1)} ${H} L0 ${H}Z`} />}
            <path className="ln2" d={p2} />
            <path className="ln" d={p} pathLength={1} />
          </svg>
          {hover !== null && (
            <>
              <span className="rp-cdot" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(shown[hover]) / H) * 100}%` }} aria-hidden />
              <div className="rp-ctip" style={{ left: `${Math.min(88, Math.max(12, (x(hover) / W) * 100))}%`, top: `${(y(shown[hover]) / H) * 100}%` }} aria-hidden>
                <b>{dayName(hover)}</b>
                <span>
                  {curName}: {money(shown[hover])}
                </span>
                <span>
                  {prevName}: {money(lastMonth[hover] ?? 0)}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

/* each way's own logo in the legend, as the Wallet shows them (owner, 16 Dec 2026: logos, not the names written);
   cash has none, so the Wallet's cash note; the name stays for screen readers and on hover */
const PAY_LOGO: Partial<Record<PayKey, string>> = { cliq: "/logos/cliq.png", card: "/logos/visa.png" };
function PayMark({ k, name }: { k: PayKey; name: string }) {
  if (k === "none") return <>{name}</>;
  return (
    <span className="rp-paylogo" title={name}>
      {k === "cash" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="rgb(var(--dk-good))" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={IC.cash.d[0]} />
        </svg>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a small fixed logo from public/logos
        <img src={PAY_LOGO[k]} alt="" />
      )}
      <span className="sr-only">{name}</span>
    </span>
  );
}

/* «طرق الدفع»: a ring of the period's orders by how they were paid (the period's figures, PageFigures.pay), the count in
   its centre, each way's share beside it. Orders added by hand with no way saved show as «غير مسجّلة» only when there
   are some. */
function Payments({ p, lang }: { p: PageFigures["pay"]; lang: "ar" | "en" }) {
  const w = reportsCopy[lang];
  const parts: { k: PayKey; color: string }[] = [
    /* the brand palette (globals.css): Lavender, Dark, Lavender tint, and Line for the unrecorded ones */
    { k: "cash", color: "rgb(var(--lavender))" },
    { k: "cliq", color: "rgb(var(--dark))" },
    { k: "card", color: "rgb(var(--lavender-tint))" },
    ...(p.none.count ? [{ k: "none" as PayKey, color: "rgb(var(--divider))" }] : []),
  ];
  const total = parts.reduce((s, x) => s + p[x.k].count, 0);
  let at = 0;
  const ring = total
    ? parts
        .map(({ k, color }) => {
          const from = at;
          at += (p[k].count / total) * 100;
          return `${color} ${from}% ${at}%`;
        })
        .join(",")
    : "var(--r-soft) 0% 100%";
  return (
    <section className="rp-card rp-s4 rp-reveal" style={{ animationDelay: "0.15s" }}>
      <h2 style={{ marginBottom: 14 }}>{w.payments}</h2>
      <div className="rp-pay">
        <div className="rp-ring" style={{ background: `conic-gradient(${ring})` }}>
          <div>
            <div>
              <b>{total.toLocaleString("en-US")}</b>
              {/* "1 order", not "1 orders" (Arabic keeps «طلب» under any number) */}
              <small>{lang === "en" && total === 1 ? "order" : w.ordersUnit}</small>
            </div>
          </div>
        </div>
        <div className="rp-paylist">
          {parts.map(({ k, color }) => (
            <div key={k}>
              <i style={{ background: color }} />
              <PayMark k={k} name={w.pays[k]} />
              <b dir="ltr">{total ? Math.round((p[k].count / total) * 100) : 0}%</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* «الأكثر مبيعاً»: the period's top 5 products by units sold (the period's figures: closedMonths.ts bestSellers), with
   the product's own picture as it is now, its count and a bar that fills in one after another */
function BestSellers({ figures, products, lang, wide }: { figures: PageFigures; products: Product[]; lang: "ar" | "en"; wide: boolean }) {
  const w = reportsCopy[lang];
  const top = bestSellers(figures).slice(0, 5);
  const byName = new Map(products.filter((p) => !p.deletedAt).map((p) => [p.name, p]));
  const most = Math.max(1, ...top.map((t) => t.qty));
  return (
    <section className={`rp-card ${wide ? "" : "rp-s5"} rp-reveal`} style={{ animationDelay: "0.25s", ...(wide ? { gridColumn: "span 12" } : {}) }}>
      <h2 style={{ marginBottom: 12 }}>{w.best}</h2>
      {top.length === 0 ? (
        <EmptyState compact icon={<Ico k="box" size={32} />} hint={w.noData} />
      ) : (
        top.map((t, i) => {
          const pic = byName.get(t.name)?.images?.[0];
          return (
            <div key={t.name} className="rp-best">
              <div className="rp-thumb">
                {/* eslint-disable-next-line @next/next/no-img-element -- the product's own picture (data or /media), as the Products page shows it */}
                {pic ? <img src={pic} alt="" /> : <Ico k="box" size={22} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="rp-best-row">
                  <span dir="auto">{t.name}</span>
                  <b>{t.qty.toLocaleString("en-US")}</b>
                </div>
                <div className="rp-meter">
                  <span style={{ width: `${(t.qty / most) * 100}%`, animationDelay: `${i * 0.08}s` }} />
                </div>
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}

/* ---------- «فترة أخرى» / "Other period": any month, quarter or year ---------- */

/** The page's fixed period: this month, worked out now from the store's orders (closed months, owner 20 Dec 2026: the
    page shows whole months only, a month that has ended as it was saved when it closed) */
const THIS_MONTH: Period = { kind: "thisMonth" };
/** The switch's second choice: the other period picked in its popover */
const OTHER = 1;
type OtherKind = "month" | "quarter" | "year";
const OTHER_KINDS: readonly OtherKind[] = ["month", "quarter", "year"];

/* The other period's popover, under the period switch (as the Wallet's range): a switch of what to pick (a month, a
   quarter or a year), then the month and year, the quarter and year or the year, from the store's first order's year to
   this one (none in the future), and «عرض». Escape, or a press outside it, closes it and keeps the period as it was. The
   focus goes back to the «فترة أخرى» choice. Every day is a Jordan day. */
function OtherRange({ lang, now, firstYear, oldest, current, onPick, onClose }: { lang: "ar" | "en"; now: number; firstYear: number; oldest: { month: string; plan: PlanId | null } | null; current: Period | null; onPick: (p: Period) => void; onClose: (focusBack: boolean) => void }) {
  const w = reportsCopy[lang];
  const box = useRef<HTMLDivElement>(null);
  const today = jordanParts(now);
  const [kind, setKind] = useState<OtherKind>(current?.kind === "month" || current?.kind === "quarter" || current?.kind === "year" ? current.kind : "month");
  const [year, setYear] = useState(current && "year" in current ? current.year : today.y);
  const [month, setMonth] = useState(current?.kind === "month" ? current.month : today.m);
  const [quarter, setQuarter] = useState(current?.kind === "quarter" ? current.quarter : Math.ceil(today.m / 3));
  const years = Array.from({ length: Math.max(1, today.y - firstYear + 1) }, (_, i) => today.y - i);
  /* no month or quarter after this one */
  const lastMonth = year === today.y ? today.m : 12;
  const lastQuarter = year === today.y ? Math.ceil(today.m / 3) : 4;
  const m = Math.min(month, lastMonth);
  const q = Math.min(quarter, lastQuarter);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose(true);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      /* the period switch's own presses are its own (the choice toggles the popover) */
      if (box.current?.parentElement?.contains(t)) return;
      onClose(false);
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose]);

  const picked: Period = kind === "month" ? { kind, year, month: m } : kind === "quarter" ? { kind, year, quarter: q } : { kind: "year", year };
  /* before the months his plan's reports go back to (`oldest`, components/plans.ts): the server refuses it, said here */
  const tooOld = !!oldest && [...monthsOfPeriod(picked, now)].sort()[0] < oldest.month;
  const pick = (p: Period) => {
    onPick(p);
    onClose(true);
  };

  return (
    <div ref={box} className="rp-range" role="dialog" aria-label={w.otherTitle}>
      <p>{w.otherTitle}</p>
      <Seg label={w.otherTitle} rtl={lang === "ar"} value={kind} onPick={setKind} options={OTHER_KINDS.map((k) => [k, w.otherKinds[k]] as [OtherKind, string])} />
      {/* not a form: picking a period only changes what the page shows (the tour locks forms: DemoBoot.tsx) */}
      <div className="rp-range-row">
        {kind === "month" && (
          <label className="rp-range-f">
            <span>{w.pickMonth}</span>
            <select value={m} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: lastMonth }, (_, i) => i + 1).map((x) => (
                <option key={x} value={x}>{w.monthName(x)}</option>
              ))}
            </select>
          </label>
        )}
        {kind === "quarter" && (
          <label className="rp-range-f">
            <span>{w.pickQuarter}</span>
            <select value={q} onChange={(e) => setQuarter(Number(e.target.value))}>
              {Array.from({ length: lastQuarter }, (_, i) => i + 1).map((x) => (
                <option key={x} value={x}>{w.quarterName(x)}</option>
              ))}
            </select>
          </label>
        )}
        <label className="rp-range-f">
          <span>{w.pickYear}</span>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="rp-btn rp-btn--ink rp-btn--sm"
          disabled={tooOld}
          onClick={() => pick(picked)}
        >
          {w.apply}
        </button>
      </div>
      {tooOld && oldest && (
        <p role="status">
          {planLockWords[lang].title("reportHistory", oldest.plan)}.{" "}
          <Link href={askPlanHref("reportHistory", oldest.plan)} className="font-semibold text-primary hover:underline">{planLockWords[lang].ask}</Link>
        </p>
      )}
      <small>{w.jordanTime}</small>
    </div>
  );
}

/** A period's figures and the period before's (closedMonths.ts periodFigures), and each of its months with when it closed */
type PeriodResult = { figures: PageFigures; prev: PageFigures; months: MonthState[] };

/* a month, quarter or year from the server (app/api/closed-months): its closed months as saved, the open one worked out
   now; null when it did not come */
async function serverFigures(p: Period): Promise<PeriodResult | null> {
  const r = await merchantCall(`/api/closed-months?period=${encodeURIComponent(JSON.stringify(p))}&part=figures`, "GET");
  const d = r?.status === 200 && r.data.result === "ok" ? r.data : null;
  return d && d.figures && typeof d.figures === "object" && d.prev && typeof d.prev === "object" && Array.isArray(d.months) ? { figures: d.figures, prev: d.prev, months: d.months } : null;
}

/** The figures of a month, quarter or year the page shows (closed months, owner 20 Dec 2026): a signed-in store's from
    the server, which closes each month that has ended once and reads it as saved after that; the tour's, and a store
    kept only in this browser, closed here with the same function (tourClosedMonths.ts browserSource), only once its
    orders (and visits, when counted) have loaded, so a month is never closed without them. `period` null: this month,
    worked out on the page. Read again when the period changes, and in the browser when the orders do. */
function useClosedFigures(
  period: Period | null,
  input: { orders: StoreOrders["orders"]; products: Product[]; visits: VisitStats | null; ready: boolean; now: number; readAt: number | null },
): { state: "loading" | "ready" | "failed"; result: PeriodResult | null; retry: () => void } {
  /* read again when a month ends and once it has settled (closedMonths.ts SETTLE_MS), so a picked month left open past
     its end turns into a closed one (or one not closed) instead of keeping its live answer */
  const key = period ? `${JSON.stringify(period)}|${monthOf(input.now)}|${monthOf(input.now - SETTLE_MS)}` : "";
  /* the last answer and the period it is for; result null: it failed */
  const [got, setGot] = useState<{ key: string; result: PeriodResult | null }>({ key: "", result: null });
  const [tries, setTries] = useState(0);
  const server = onServer();
  const now = useRef(input.now);
  now.current = input.now;
  /* a picked period that still has this month in it (December, Q4, 2026) moves with the orders like «هذا الشهر»: on the
     server path it is asked again at each successful read of the orders (every minute; not while none has come, which
     would ask again at every render), its last answer staying in view meanwhile and through a failed ask */
  const moving = !!period && monthsOfPeriod(period, input.now).some((m) => !monthEnded(m, input.now));
  useEffect(() => {
    if (!period || (!server && !input.ready)) return;
    let live = true;
    const load = server
      ? serverFigures(period)
      : periodFigures(period, now.current, browserSource({ orders: input.orders, products: input.products, visits: input.visits, now: now.current, tour: demoActive() })).catch(() => null);
    /* a failed ask again for the same period keeps the figures already shown (a failed first ask shows the failure) */
    void load.then((r) => live && setGot((g) => (!r && g.key === key && g.result ? g : { key, result: r })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tries, server, server || input.ready, server ? null : input.orders, server ? null : input.products, server ? null : input.visits, server && moving ? input.readAt : null]);
  const retry = useCallback(() => {
    setGot({ key: "", result: null });
    setTries((n) => n + 1);
  }, []);
  if (!period || got.key !== key) return { state: "loading", result: null, retry };
  return got.result ? { state: "ready", result: got.result, retry } : { state: "failed", result: null, retry };
}

/* a closed month's closing moment as the status line writes it: day, month and year in Jordan time */
const closedDay = (t: number, lang: "ar" | "en") => new Intl.DateTimeFormat(dateLocale(lang), { day: "numeric", month: "long", year: "numeric", timeZone: JORDAN_TZ }).format(new Date(t));

/* a card still waiting for the period's figures: its title over a grey block */
function WaitCard({ title, className, style }: { title: string; className: string; style?: React.CSSProperties }) {
  return (
    <section className={`rp-card rp-wait ${className}`} style={style} aria-busy="true">
      <h2 style={{ marginBottom: 14 }}>{title}</h2>
      <span className="rp-ph" />
    </section>
  );
}

function ReportsOverview({ lang }: { lang: "ar" | "en" }) {
  const w = reportsCopy[lang];
  const rtl = lang === "ar";
  const settings = usePublicSettings().reports_features;
  /* Diwan's switches, and his plan's (components/plans.ts): a part his plan doesn't have shows as a calm locked card */
  const plan = usePlan();
  const locked = (f: "busiestTimes" | "reportFiles") => !!plan && !plan.features[f];
  const features = { files: settings.files && !locked("reportFiles"), activity: settings.activity && !locked("busiestTimes") };
  /* 0: this month (the page opens on it), OTHER: the other period picked */
  const [period, setPeriod] = useState(0);
  /* the other period picked (a month, quarter or year), kept while he is on the page (this month isn't saved either) */
  const [other, setOther] = useState<Period | null>(null);
  const [picking, setPicking] = useState(false);
  const periodBox = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<PanelKind>(null);
  /* «أقسام التقارير»: the overview, or the report sections (Summary, Sales, Orders: ReportSections.tsx), kept in the address
     (/reports?view=sections&tab=sales) so a reload, a shared link and the browser's back button keep the same one */
  const [sections, setSections] = useState(false);
  const [tab, setTab] = useState<SectionTab>("summary");
  useEffect(() => {
    const read = () => {
      const q = new URLSearchParams(window.location.search);
      const t = q.get("tab") as SectionTab | null;
      setSections(q.get("view") === "sections");
      setTab(t && SECTION_TABS.includes(t) ? t : "summary");
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const openSections = (on: boolean, t: SectionTab = tab) => {
    setSections(on);
    setTab(t);
    const q = new URLSearchParams(window.location.search);
    if (on) {
      q.set("view", "sections");
      q.set("tab", t);
    } else {
      q.delete("view");
      q.delete("tab");
    }
    const search = q.toString();
    /* opening or closing the sections is a step back can undo; moving between the tabs only changes the address */
    const url = `${window.location.pathname}${search ? `?${search}` : ""}`;
    if (on === sections) window.history.replaceState(window.history.state, "", url);
    else window.history.pushState(window.history.state, "", url);
  };
  const data = useStoreOrders();
  const visits = useStoreVisits();
  usePageTitle(`${brandName(lang)} | ${sections ? `${w.sections} · ${w.sec.tabs[tab]}` : w.eyebrow}`);

  /* "now" moves on with each read of the orders (every minute), so a page left open past midnight follows the new day */
  const now = data.at ?? new Date();
  const chosen: Period = period === OTHER && other ? other : THIS_MONTH;
  /* this month is worked out here, from the store's orders as they are now (live); a month, quarter or year reads its
     closed months as saved (useClosedFigures) */
  const isLive = chosen.kind === "thisMonth";
  const { span, prev } = periodSpans(chosen, now);
  /* today in Jordan: the activity card moves on to a new day at Jordan's midnight */
  const dayKey = jordanDayKey(now.getTime());
  /* the years offered: from the store's first order's year to this one */
  const firstAt = useMemo(() => {
    let t = Infinity;
    for (const o of data.orders) if (o.created > 0 && o.created < t) t = o.created;
    return Number.isFinite(t) ? Math.min(t, now.getTime()) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.orders]);
  const firstYear = jordanParts(firstAt ?? now.getTime()).y;
  const closePicker = useCallback((focusBack: boolean) => {
    setPicking(false);
    if (focusBack) requestAnimationFrame(() => periodBox.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true }));
  }, []);

  /* this month's figures and the same first days of last month's, from the store's orders now */
  const history = visits.stats?.history ?? null;
  const liveResult = useMemo((): PeriodResult | null => {
    if (!isLive) return null;
    return {
      figures: pageFigures(data.orders, data.products, span, history),
      prev: pageFigures(data.orders, data.products, prev, history),
      months: [{ month: monthOf(now.getTime()), closedAt: null }],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive, data.orders, data.products, history, span.from, span.to, prev.from, prev.to]);
  const closed = useClosedFigures(isLive ? null : chosen, {
    orders: data.orders,
    products: data.products,
    visits: visits.stats,
    ready: data.state === "ready" && (!visits.on || visits.loaded),
    now: now.getTime(),
    readAt: data.at?.getTime() ?? null,
  });
  /* the figures shown: null while they load (or when a month, quarter or year could not be read) */
  const shown = isLive ? (data.state === "ready" ? liveResult : null) : closed.result;
  const figuresFailed = !isLive && closed.state === "failed";

  /* the line by the heading: this month (or the month now) is open and moves; a month that has ended shows the day it
     closed; a quarter or a year, whether every month of it is closed */
  const months = shown?.months ?? [];
  const status = monthsStatus(months, now.getTime(), w, (t) => closedDay(t, lang));

  const kpiFigures = useMemo(() => {
    if (!shown) return null;
    const { figures: f, prev: b } = shown;
    /* the KPI badges' whole percent, rounded once from the exact pair (reportBits.tsx changeOf); the orders placed as
       the Orders section counts them (storeNumbers.ts ordersReport), so a closed period's count never changes (R21) */
    const d = (a: number | null, z: number | null) => changeOf(a, z);
    return {
      sales: { value: f.sum.figures.net, delta: d(f.sum.figures.net, b.sum.figures.net) },
      orders: { value: f.o.all, delta: d(f.o.all, b.o.all) },
      visits: f.visits !== null ? { value: f.visits, delta: d(f.visits, b.visits) } : null,
      customers: { value: f.c.newCustomers, delta: d(f.c.newCustomers, b.c.newCustomers) },
    };
  }, [shown]);

  const activity = useMemo(
    () => activityData(data.orders, visits.stats?.history ?? null, visits.stats?.weekHours ?? null, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.orders, visits.stats, dayKey],
  );

  /* the orders are loading, or the period's figures are */
  const loading = data.state === "loading" || (!shown && !figuresFailed);
  /* the note when not every store order could be read (components/orderCut.ts) */
  const cut = cutNote(data.cutBefore, lang);
  /* what a report's file is made from, read at the moment he makes it; nothing while his orders (or, signed in, his
     visits) are still loading, so a file is never made of numbers that aren't there yet */
  const inputs = (): ReportInputs | null => (data.state !== "ready" || (visits.on && !visits.loaded) ? null : {
    lang,
    orders: data.orders,
    products: data.products,
    visits: visits.stats,
    signedIn: visits.on,
    tour: demoActive(),
    storeName: loadSetup()?.name ?? "",
    now: new Date(),
    cutBefore: data.cutBefore,
  });

  const kf = kpiFigures;
  const kpis: { icon: keyof typeof ICON; label: string; node: React.ReactNode; money?: boolean; delta: number | null }[] = kf
    ? [
        { icon: "trend", label: w.kpis[0], node: merchantMoney(kf.sales.value), money: true, delta: kf.sales.delta },
        { icon: "orders", label: w.kpis[1], node: kf.orders.value.toLocaleString("en-US"), delta: kf.orders.delta },
        {
          icon: "eye",
          label: w.kpis[2],
          /* visits are counted only for a signed-in store; while they load, a grey block */
          node: kf.visits ? kf.visits.value.toLocaleString("en-US") : visits.on && !visits.loaded ? <span className="rp-ph" /> : <span title={w.visitsOff}>—</span>,
          delta: kf.visits?.delta ?? null,
        },
        { icon: "users", label: w.kpis[3], node: kf.customers.value.toLocaleString("en-US"), delta: kf.customers.delta },
      ]
    : (["trend", "orders", "eye", "users"] as const).map((icon, i) => ({ icon, label: w.kpis[i], node: null, delta: null }));

  /* a month, quarter or year that could not be read: says so, with a way to ask again (never zeros) */
  const failedBox = (
    <div role="alert" className="rp-card rp-none">
      <p style={{ color: "var(--r-bad)", margin: 0 }}>{w.figuresFailed}</p>
      <button type="button" className="rp-btn rp-btn--ghost" onClick={closed.retry}>
        {w.retry}
      </button>
    </div>
  );

  return (
    <div className="rp" dir={rtl ? "rtl" : "ltr"}>
      {/* The heading on one line (owner, 20 Dec 2026, Downloads/Dukkan-QA/reports-header-ideas.html idea 1, with the
          create button's drop-down): «التقارير» and whether the period is saved, then the period and «+ إنشاء تقرير ▾»
          (its ▾: «إدارة التقارير»); under it the tabs «نظرة عامة | الملخص | المبيعات | الطلبات». No eyebrow, no line
          under the title, no «أقسام التقارير» button or back link, no icons on the buttons. */}
      <div className="rp-head rp-head--line rp-reveal">
        <h1>{w.eyebrow}</h1>
        {/* closed months (owner, 20 Dec 2026): whether the period's figures are saved or still move */}
        {status && (
          <p className="rp-closed" role="status">
            {status}
          </p>
        )}
        <div className="rp-bar">
          {/* the period (the app's drop-down): this month, the other period picked if any, and «فترة أخرى…», which
              opens the choice of a month, quarter or year */}
          <div ref={periodBox} className="rp-period">
            <Select
              size="sm"
              aria-label={w.periodLabel}
              value={period === OTHER && other ? "other" : "this"}
              onChange={(v) => {
                if (v === "this") {
                  setPeriod(0);
                  setPicking(false);
                } else if (v === "other") setPeriod(OTHER);
                else setPicking(true);
              }}
              options={[
                { value: "this", label: w.periodName(THIS_MONTH) },
                ...(other ? [{ value: "other", label: w.periodName(other) }] : []),
                { value: "pick", label: w.otherPeriodPick },
              ]}
            />
            {picking && (
              <OtherRange
                lang={lang}
                now={now.getTime()}
                firstYear={firstYear}
                oldest={plan?.reportsFrom ? { month: plan.reportsFrom, plan: plan.from.reportHistory } : null}
                current={other}
                onPick={(p) => {
                  setOther(p);
                  setPeriod(OTHER);
                }}
                onClose={closePicker}
              />
            )}
          </div>
          {settings.files && plan && locked("reportFiles") && (
            <Link href={askPlanHref("reportFiles", plan.from.reportFiles)} className="rp-btn rp-btn--ghost" title={planLockWords[lang].title("reportFiles", plan.from.reportFiles)}>
              <LockIcon size={18} />
              {FEATURE_NAMES.reportFiles[lang]} · {planLockWords[lang].chip(plan.from.reportFiles)}
            </Link>
          )}
          {features.files && <CreateSplit lang={lang} onCreate={() => setPanel("create")} onManage={() => setPanel("manage")} />}
        </div>
      </div>
      {/* the overview and the report sections as one row of tabs, kept in the address (?view=sections&tab=…) */}
      <nav className="rp-utabs rp-reveal" role="tablist" aria-label={w.sec.tabsLabel}>
        {(["overview", ...SECTION_TABS] as const).map((t) => {
          const on = t === "overview" ? !sections : sections && tab === t;
          return (
            <button key={t} type="button" role="tab" aria-selected={on} className={on ? "is-on" : undefined} onClick={() => (t === "overview" ? openSections(false) : openSections(true, t))}>
              {t === "overview" ? w.sec.overview : w.sec.tabs[t]}
            </button>
          );
        })}
      </nav>

      {cut && data.state !== "failed" && (
        /* not every store order could be read: said for every period, the change badges' period before included (an
           unread older order can be sold or refunded in any of them: R26, R32) */
        <p role="status" className="rp-card" style={{ color: "var(--r-bad)", margin: "0 0 12px" }}>
          {cut.text}
        </p>
      )}
      {data.state === "failed" ? (
        /* the first read of the orders did not come: says so, with a way to ask again (never zeros) */
        <div role="alert" className="rp-card rp-none">
          <p style={{ color: "var(--r-bad)", margin: 0 }}>{w.failed}</p>
          <button type="button" className="rp-btn rp-btn--ghost" onClick={() => void data.reload()}>
            {w.retry}
          </button>
        </div>
      ) : figuresFailed ? (
        failedBox
      ) : sections ? (
        <>
          {loading || !shown ? (
            <div className="rp-sec" aria-busy="true">
              <p className="rp-sr" role="status">{w.loading}</p>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="rp-card rp-sc rp-x6">
                  <span className="rp-ph" style={{ width: "40%" }} />
                  <div className="rp-bigbox">
                    <span className="rp-ph" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ReportSections
              lang={lang}
              tab={tab}
              figures={shown.figures}
              prev={shown.prev}
              products={data.products}
              /* the abandoned carts are kept for 30 days: every period shows the last 30 */
              period={2}
              activity={activity}
              activityOn={features.activity}
            />
          )}
        </>
      ) : (
        <>
          <div className="rp-kpis rp-reveal" style={{ animationDelay: "0.05s" }} aria-busy={loading}>
            {loading && <p className="rp-sr" role="status">{w.loading}</p>}
            {kpis.map((k) => (
              <div key={k.icon} className="rp-card">
                <div className="rp-kpi">
                  <Ico k={k.icon} size={30} />
                  <div>
                    <p>{k.label}</p>
                    {loading || !kf ? (
                      <b>
                        <span className="rp-ph" />
                      </b>
                    ) : (
                      <b>
                        <span>
                          {k.node}
                          {k.money && <small> {w.currency}</small>}
                        </span>
                        <Change value={k.delta} none={w.noCompare} />
                      </b>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {data.state === "ready" && (
            /* the daily sales, the payments and the best sellers are the period's (a grey card while a month, quarter or
               year loads; the daily sales of a picked one against the period before it, named so); the activity is
               always its last months', as its own title says */
            <div className="rp-grid">
              {isLive ? (
                <DailySales orders={data.orders} now={now} lang={lang} />
              ) : shown ? (
                <DailySales orders={data.orders} now={now} lang={lang} picked={{ cur: shown.figures.x.days, prev: shown.prev.x.days, curName: w.periodName(chosen), prevName: monthsOfPeriod(chosen, now.getTime()).some((m) => !monthEnded(m, now.getTime())) ? w.sameDaysOf(w.periodName(previousPeriod(chosen))) : w.periodName(previousPeriod(chosen)) }} />
              ) : (
                <WaitCard title={w.dailySales} className="rp-s8" style={{ animationDelay: "0.1s" }} />
              )}
              {shown ? <Payments p={shown.figures.pay} lang={lang} /> : <WaitCard title={w.payments} className="rp-s4" style={{ animationDelay: "0.15s" }} />}
              {settings.activity && plan && locked("busiestTimes") && (
                <PlanLock lang={lang} feature="busiestTimes" plan={plan.from.busiestTimes} text={lang === "ar" ? "الأيام والساعات التي يزورك ويطلب فيها عملاؤك أكثر." : "The days and hours your customers visit and order the most."} style={{ gridColumn: "1 / -1" }} />
              )}
              {features.activity && <ReportsActivity data={activity} lang={lang} campaignsHref="/marketing/campaigns" />}
              {shown ? (
                <BestSellers figures={shown.figures} products={data.products} lang={lang} wide={!features.activity} />
              ) : (
                <WaitCard title={w.best} className={features.activity ? "rp-s5" : ""} style={features.activity ? undefined : { gridColumn: "span 12" }} />
              )}
            </div>
          )}
        </>
      )}
      {features.files && <ReportsPanels open={panel} setOpen={setPanel} lang={lang} inputs={inputs} />}
    </div>
  );
}

/* «+ إنشاء تقرير ▾» (owner, 20 Dec 2026): the dark button makes a report; its ▾ drops the app's menu with
   «إدارة التقارير» (the list of saved reports, where creating one lands too) */
function CreateSplit({ lang, onCreate, onManage }: { lang: "ar" | "en"; onCreate: () => void; onManage: () => void }) {
  const w = reportsCopy[lang];
  const more = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="rp-split">
      <button type="button" className="rp-btn rp-btn--ink" onClick={onCreate}>
        + {w.create}
      </button>
      <button ref={more} type="button" className="rp-btn rp-btn--ink rp-split-more" aria-label={w.moreFiles} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <GooeyMenu
        open={open}
        onClose={(why) => {
          setOpen(false);
          if (why === "escape") more.current?.focus();
        }}
        anchor={more}
        align="end"
        width={220}
        aria-label={w.moreFiles}
        items={[{ key: "manage", label: w.manage, onSelect: onManage }]}
      />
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

/** /reports: the Reports page. The older section reports (/reports?section=…, the home page's abandoned carts link) keep
    the page that was here before, until the owner decides about them (decisions-later.md, Reports A45–A50). The platform
    tour shows the new page too, with the made-up store's orders (owner, 18 Dec 2026: "why is Reports the old one"). */
export function Reports() {
  const { lang } = usePrefs();
  /* null until the browser has read the address and whether the tour is on */
  const [view, setView] = useState<"new" | "old" | null>(null);
  useEffect(() => setView(new URLSearchParams(window.location.search).has("section") ? "old" : "new"), []);
  if (view === "old") return <SectionReports />;
  return (
    <div className="dash min-h-screen bg-page">
      {/* one side-menu entry, «التقارير», with no tabs under it (the mock-up) */}
      <DashboardBar active="reports" subtabs={[]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {view && <ReportsOverview lang={lang} />}
      </main>
    </div>
  );
}

/* The page as it was before the mock-up's: a side menu of sections, the profit cards and the summary (the tour's made-up
   numbers, or a real store's section report) */
function SectionReports() {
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
  const cur = r.currency;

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
  const formatDate = (d: Date) =>
    new Intl.DateTimeFormat(dateLocale(lang), { day: "numeric", month: "short", year: "numeric", timeZone: JORDAN_TZ }).format(d);
  const start = new Date(span.from);
  const end = new Date(span.to - 1);
  const rangeText = `${formatDate(start)} - ${formatDate(end)}`;
  const timeText = updatedAt ? updatedAt.toLocaleTimeString(dateLocale(lang)) : "";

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
    { help: "taxes", label: r.rows[5], value: figures.taxes, tone: COST_TONE, slot: 10 },
    { help: "fees", label: r.rows[6], value: figures.fees, tone: COST_TONE, slot: 11 },
    { help: "totalCosts", label: r.rows[7], value: costs, tone: COST_TONE, slot: 12 },
    { help: "netProfit", label: r.rows[8], value: profit, tone: "text-success", slot: 13 },
  ];

  const ab = abandonedFigures(range, seed, sample);
  const tourProducts = useTourProducts();
  const productNames = tourProducts.length ? tourProducts : content[lang].dashboard.products.map((p) => p.name);
  const [topOpen, setTopOpen] = useState(false);
  const abTop = Math.max(...ab.top, 1);
  const abCards: { id: WidgetId; help: HelpKey; title: string; node: React.ReactNode; color: string; slot: number; badge?: boolean }[] = [
    { id: "ab1", help: "abandoned", title: r.abandoned.cards[0], node: <AnimatedNumber value={ab.count} />, color: "text-primary", slot: 21, badge: true },
    { id: "ab2", help: "lostRevenue", title: r.abandoned.cards[1], node: <Money value={ab.lost} currency={cur} />, color: COST_TONE, slot: 22 },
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
              <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${Math.min(ab.rate * 4, 100)}%` }} />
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
      {/* TODO: the "Reports" subtab (saved reports) has no page yet, so a real store shows only "Store performance";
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
              <span className="text-sm text-muted"><bdi>{formatDate(start)}</bdi> – <bdi>{formatDate(end)}</bdi></span>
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
                          <p className={`text-6xl font-bold ${card.color}`}><Money value={card.value} currency={cur} /></p>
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
                              <span className={`min-w-[6.5rem] text-end font-bold ${row.tone}`}><Money value={row.value} currency={cur} /></span>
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
          inputs={() => ({ lang, orders: data.orders, products: data.products, visits: tourVisitStats(), signedIn: false, tour: true, storeName: loadSetup()?.name ?? "", now: new Date() })}
        />
      )}
    </div>
  );
}
