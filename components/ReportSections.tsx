"use client";

/* «أقسام التقارير» / "Report sections": the Reports page's three sections, Summary, Sales and Orders (owner, 18 Dec 2026,
   modelled on a store-performance report he showed us: big figures, then lists, each with a «?» that says what it is and
   how it is worked out). Opened by the «أقسام التقارير» button on the Reports page (components/Reports.tsx), at
   /reports?view=sections&tab=summary|sales|orders, with the page's own period.

   Every number comes from the page's figures of the period (components/closedMonths.ts PageFigures: this month worked out
   now from the store's orders and products, a month that has ended as it was saved when it closed, a quarter or a year
   its months added up), made by the shared maths (storeNumbers.ts, sectionNumbers.ts). Every day is a Jordan day
   (jordanTime.ts). What Bastah does not know is left out rather than shown as 0: taxes (no sales tax data yet), payment
   processing fees (customers pay the merchant directly) and what he pays his own courier for a paid delivery (the fee
   the customer paid passes on to it). Styled by components/reports.css (.rp-sec…). */

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { dateLocale } from "./content";
import { EmptyState } from "./dash/EmptyState";
import { merchantCall, onServer } from "./merchantApi";
import { merchantMoney } from "./moneyText";
import { ordersCopy, type StatusKey } from "./ordersContent";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { useCategoryItems } from "./productFields";
import { storeToday, type Product } from "./records";
import { AnimatedNumber, Change, changeOf, InfoTip, Money, pctDecimals, type HelpInfo } from "./reportBits";
import { promotionName, SECTION_TOP, summaryFigures, type Row, type Way } from "./sectionNumbers";
import { reportsCopy } from "./reportsContent";
import { ReportsActivity, type ActivityData } from "./ReportsActivity";
import { rateText } from "./commission";
import { useCartSums } from "./storeCartsSummary";
import { shownCategory } from "./storefront/categories";
import { divFils, fromFils, ratePercent, toFils } from "./storeNumbers";
import type { PageFigures } from "./closedMonths";
import { JORDAN_TZ } from "./jordanTime";

export type SectionTab = "summary" | "sales" | "orders";
export const SECTION_TABS: readonly SectionTab[] = ["summary", "sales", "orders"];

type Lang = "ar" | "en";

/** Bastah's commission rate for this store: its own (the Wallet's answer, GET /api/wallet, for a signed-in store: Bastah's
    rate, or the store's own one set by Bastah's team), else Bastah's starting rate (the tour, a store not signed in: the
    commission is not one of the public settings, and such a store owes none) */
export function useCommissionRate(): number {
  const all = SETTING_DEFAULTS.commission.rateBp;
  const [own, setOwn] = useState<number | null>(null);
  useEffect(() => {
    if (!onServer()) return;
    let live = true;
    let timer = 0;
    /* asked again every 20 seconds until it comes (a failed read would otherwise leave Bastah's starting rate in place of
       the store's own for the whole visit) */
    const ask = () => {
      const day = storeToday();
      void merchantCall(`/api/wallet?from=${day}&to=${day}`, "GET").then((r) => {
        if (!live) return;
        const v = r?.status === 200 ? Number(r.data.wallet?.settings?.rateBp) : NaN;
        if (Number.isFinite(v) && v >= 0) setOwn(v);
        else timer = window.setTimeout(ask, 20_000);
      });
    };
    ask();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, []);
  return own ?? all;
}

/* ---------------------------------------------------------------- small pieces */

/** A card: its «?» and title, an optional badge on the other side, and what it shows */
function Card({ info, size, side, children }: { info: HelpInfo; size: 4 | 5 | 6 | 12; side?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={`rp-card rp-sc rp-x${size}`}>
      <div className="rp-sc-hd">
        <h2>
          <InfoTip info={info} />
          {info.title}
        </h2>
        {side}
      </div>
      <div className="rp-sc-bd">{children}</div>
    </section>
  );
}

/** The big number of a card; `tone` "good" (profit, green Success text), "bad" (costs, rose) or the page's ink */
function Big({ tone, children, note }: { tone?: "good" | "bad"; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="rp-bigbox">
      <p className={`rp-big${tone ? ` ${tone}` : ""}`}>{children}</p>
      {note}
    </div>
  );
}

const Count = ({ n }: { n: number }) => (
  <span dir="ltr">
    <AnimatedNumber value={n} />
  </span>
);

/** A rate with its bar and the two counts it comes from */
function RateBlock({ value, labels, a, b, tone }: { value: number; labels: string[]; a: number; b: number; tone?: "good" | "bad" }) {
  return (
    <div className="rp-rate">
      <p className={`rp-big${tone ? ` ${tone}` : ""}`}>
        <span dir="ltr">
          <AnimatedNumber value={value} decimals={pctDecimals(value)} />%
        </span>
      </p>
      <div className="rp-meter rp-meter--lg" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={labels[0]}>
        <span style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
      <ul>
        {[a, b].map((n, i) => (
          <li key={labels[i]}>
            <span>{labels[i]}</span>
            <b dir="ltr">{n.toLocaleString("en-US")}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Rows with a bar each, biggest first; `shown` is what the row says at its end, `sub` a second line */
function List({ rows, empty, max = 6 }: { rows: { label: string; value: number; shown: string; sub?: string }[]; empty: string; max?: number }) {
  const top = rows.filter((r) => r.value > 0).slice(0, max);
  if (!top.length) return <EmptyState compact icon="reports" hint={empty} className="rp-sc-empty" />;
  const most = Math.max(...top.map((r) => r.value), 1);
  return (
    <ul className="rp-list">
      {top.map((r, i) => (
        <li key={`${r.label}-${i}`}>
          <div className="rp-best-row">
            <span dir="auto">{r.label}</span>
            <b dir="ltr">{r.shown}</b>
          </div>
          {r.sub && <small>{r.sub}</small>}
          <div className="rp-meter">
            <span style={{ width: `${(r.value / most) * 100}%`, animationDelay: `${i * 0.06}s` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A small line chart of the period, day by day (the Reports page's daily sales line, smaller); a pointer or a tap shows
    a day's value */
function Spark({ values, days, show, label, lang }: { values: number[]; days: number[]; show: (v: number) => string; label: string; lang: Lang }) {
  const gradient = useId();
  const [hover, setHover] = useState<number | null>(null);
  const n = values.length;
  const max = Math.max(...values, 0);
  const W = 300;
  const H = 90;
  const x = (i: number) => (n > 1 ? (i * W) / (n - 1) : W / 2);
  const y = (v: number) => H - (max > 0 ? (v / max) * H * 0.9 : 0);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  /* each point is a Jordan day's first moment, so its name is written in Jordan time */
  const dayName = (t: number) => new Intl.DateTimeFormat(dateLocale(lang), { day: "numeric", month: "short", timeZone: JORDAN_TZ }).format(new Date(t));
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - box.left) / box.width) * (n - 1)))));
  };
  if (!n) return null;
  return (
    <div className="rp-chartwrap rp-spark">
      <svg
        className="rp-chart"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        style={{ direction: "ltr" }}
        role="img"
        aria-label={`${label}: ${dayName(days[0])} – ${dayName(days[n - 1])}`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      >
        <defs>
          <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopOpacity=".26" style={{ stopColor: "rgb(var(--brand))" }} />
            <stop offset="1" stopOpacity="0" style={{ stopColor: "rgb(var(--brand))" }} />
          </linearGradient>
        </defs>
        <line className="gl" x1="0" x2={W} y1={H} y2={H} />
        {n > 1 && <path fill={`url(#${gradient})`} d={`${line} L${W} ${H} L0 ${H}Z`} />}
        <path className="ln" d={line} pathLength={1} />
      </svg>
      {hover !== null && (
        <>
          <span className="rp-cdot" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(values[hover]) / H) * 100}%` }} aria-hidden />
          <div className="rp-ctip" style={{ left: `${Math.min(85, Math.max(15, (x(hover) / W) * 100))}%`, top: `${(y(values[hover]) / H) * 100}%` }} aria-hidden>
            <b>{dayName(days[hover])}</b>
            <span>{show(values[hover])}</span>
          </div>
        </>
      )}
      <div dir="ltr" className="rp-spark-ax">
        <span>{dayName(days[0])}</span>
        <span>{dayName(days[n - 1])}</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- the sections */

type Props = {
  lang: Lang;
  tab: SectionTab;
  /** the period's figures (components/closedMonths.ts PageFigures: this month worked out now, a closed month as it was
      saved, a quarter or a year its months added up) and the period before's, for the change badges */
  figures: PageFigures;
  prev: PageFigures;
  /** the store's products, for the category names */
  products: Product[];
  /** the page's period for the abandoned carts: 0 the last 7 days, 1 the last 30 days, anything else another period
      (abandoned carts are kept for 7 or 30 days only, so the others show the last 30) */
  period: number;
  activity: ActivityData;
  /** Diwan's switch for the activity card (public settings reports_features.activity) */
  activityOn: boolean;
};

/** The note under the profit (R37, finding 8 of 20 Dec 2026): nothing in these days has every cost known (no sale,
    refund or cost of such an order) while something sold: how to see a profit; else the sales left out of it (unknown
    cost); and an estimated free delivery (his own courier) inside it, only when it is one of the orders in the profit. */
export function profitNoteOf(
  sum: Pick<ReturnType<typeof summaryFigures>, "costedEntries" | "unknownCost" | "costsEstimated"> & { figures: { orders: number } },
  s: { addCosts: string; costless: (amount: string) => string; withEstimate: string },
  money: (v: number) => string,
): string | undefined {
  const lead = sum.figures.orders > 0 && sum.costedEntries === 0 ? s.addCosts : sum.unknownCost !== 0 ? s.costless(money(sum.unknownCost)) : "";
  return [lead, sum.costsEstimated ? s.withEstimate : ""].filter(Boolean).join(" · ") || undefined;
}

export function ReportSections({ lang, tab, figures, prev, products, period, activity, activityOn }: Props) {
  const w = reportsCopy[lang];
  const s = w.sec;
  const cur = w.currency;
  const money = (n: number) => `${merchantMoney(n)} ${cur}`;
  const rate = useCommissionRate();
  const cats = useCategoryItems(products);

  /* the Summary's money, every sales row by the day the order became a sale so they add up, refunds on their own day, and
     the Wallet's commission for these days apart (sectionNumbers.ts summaryFigures), with the orders, customers and the
     sections' rows, all in the period's figures */
  const n = { f: figures.sum.figures, fp: prev.sum.figures, o: figures.o, op: prev.o, c: figures.c, cp: prev.c, x: figures.x, xp: prev.x, sum: figures.sum, sumPrev: prev.sum };

  const { f, fp, o, op, c, cp, x, xp, sum, sumPrev } = n;
  /* a figure's change from the period before (reportBits.tsx changeOf: a whole percent rounded once; null when there is
     nothing earlier, or no figure, to compare with). `lowerIsBetter`: a cost or a rate of things going wrong, where a
     rise is bad news (red) and a fall good (green) */
  const badge = (now: number | null, before: number | null, lowerIsBetter = false) => <Change value={changeOf(now, before)} none={w.noCompare} lowerIsBetter={lowerIsBetter} />;
  const pct = (a: number, b: number) => ratePercent(a, b);

  const channelName = (key: string) => {
    if (key === "online") return s.online;
    if (key.startsWith("source:")) return ordersCopy[lang].sources[Number(key.slice(7))] ?? s.manual;
    return s.manual;
  };

  if (tab === "summary") {
    /* every entry on its own day (sectionNumbers.ts summaryFigures): net sales after refunds − sales with unknown cost −
       total costs = net profit, always, to the fils; the Wallet's commission for these days (by the day delivered) is a
       note under the commission row when it differs */
    const { commission: fee, wallet, costs: totalCosts, profit: netProfit, refunds, afterRefunds, unknownCost } = sum;
    const profitNote = profitNoteOf(sum, s, money);
    /* the unknown-cost line shows whenever this period or the one before has some */
    const showUnknown = unknownCost !== 0 || sumPrev.unknownCost !== 0;
    const feePrev = sumPrev.commission;
    const before = { costs: sumPrev.costs, profit: sumPrev.profit };
    /* the rate the period's commission was worked out at: one rate when every order had it (none delivered yet: the
       store's rate now), else each order's own; and when Bastah's answer to an objection set some of it (an answer given
       in these days: how much it changed, on the answer's day) */
    const rateLine = [
      fee.rates.length > 1 ? s.rateMixed : s.rateNote(rateText(fee.rates[0] ?? rate)),
      fee.adjusted ? s.rateAdjusted(money(fee.adjusted)) : fee.answered ? s.rateAnswered : "",
      wallet.fee !== fee.fee ? s.walletNote(money(wallet.fee)) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    /* the free delivery he paid for: exact with Bastah Ship, an estimate with his own courier */
    const freeNote = f.freeDeliveryEstimated ? s.estimated : undefined;
    /* `tone` "bad": a cost, where lower is better (its change badge is red when it rises); `aside`: a line beside the
       sums (the commission base), not one of them */
    const rows: { info: HelpInfo; value: number | null; before: number | null; tone?: "good" | "bad"; note?: string; href?: string; aside?: boolean }[] = [
      { info: s.gross, value: f.gross, before: fp.gross, note: f.totalOnly ? s.totalOnly(f.totalOnly) : undefined },
      { info: s.discounts, value: f.discounts, before: fp.discounts, tone: "bad" },
      { info: s.net, value: f.net, before: fp.net, tone: "good" },
      /* a refund on its own day (the sale stays on its day), and net sales after the period's refunds: beside the sums */
      { info: s.refunds, value: refunds.net, before: sumPrev.refunds.net, tone: "bad", aside: true },
      { info: s.afterRefunds, value: afterRefunds, before: sumPrev.afterRefunds, aside: true },
      { info: s.delivery, value: f.delivery, before: fp.delivery },
      { info: s.charged, value: f.charged, before: fp.charged },
      { info: s.cogs, value: sum.cogs, before: sumPrev.cogs, tone: "bad", note: f.cogsUnknown ? s.unknownCost(f.cogsUnknown) : undefined },
      { info: s.commission, value: fee.fee, before: feePrev.fee, tone: "bad", note: rateLine },
      { info: s.commissionBase, value: fee.base, before: feePrev.base, aside: true },
      { info: s.freeDelivery, value: sum.freeDelivery, before: sumPrev.freeDelivery, tone: "bad", note: freeNote },
      /* a store with a tax number: the sales tax inside its sales, less the tax given back with refunds (not his money) */
      ...(sum.vat !== null || sumPrev.vat !== null ? [{ info: s.vat, value: sum.vat ?? 0, before: sumPrev.vat ?? 0, tone: "bad" as const }] : []),
      /* the net sales after refunds of the orders with a cost not known: left out of the profit, said apart */
      ...(showUnknown ? [{ info: s.unknownLine, value: unknownCost, before: sumPrev.unknownCost, aside: true }] : []),
      { info: s.costs, value: totalCosts, before: before.costs, tone: "bad", note: sum.costsEstimated ? s.withEstimate : undefined },
      { info: s.profit, value: netProfit, before: before.profit, tone: "good", note: profitNote },
    ];
    return (
      <div key="summary" className="rp-sec rp-reveal">
        <Card info={s.gross} size={6} side={badge(f.gross, fp.gross)}>
          <Big>
            <Money value={f.gross} currency={cur} />
          </Big>
        </Card>
        <Card info={s.net} size={6} side={badge(f.net, fp.net)}>
          <Big>
            <Money value={f.net} currency={cur} />
          </Big>
        </Card>
        <Card info={s.costs} size={6} side={badge(totalCosts, before.costs, true)}>
          <Big tone="bad">
            <Money value={totalCosts} currency={cur} />
          </Big>
        </Card>
        <Card info={s.profit} size={6} side={badge(netProfit, before.profit)}>
          <Big tone="good" note={profitNote ? <small className="rp-note">{profitNote}</small> : undefined}>
            <Money value={netProfit} currency={cur} />
          </Big>
        </Card>
        <Card info={s.summary} size={12}>
          <ul className="rp-sum">
            {rows.map((r) => (
              <li key={r.info.title}>
                <span className="rp-sum-name">
                  <InfoTip info={r.info} />
                  <span>
                    {r.info.title}
                    {r.note && r.value !== null && <small>{r.note}</small>}
                  </span>
                </span>
                {r.value === null ? (
                  <Link href={r.href ?? "/products"} className="rp-link">
                    {r.note}
                  </Link>
                ) : (
                  <span className="rp-sum-val">
                    {badge(r.value, r.before, r.tone === "bad")}
                    <b className={r.tone ?? (r.aside ? "aside" : "")}>
                      <Money value={r.value} currency={cur} />
                    </b>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    );
  }

  if (tab === "sales") {
    const days = x.days.map((v) => v.day);
    const repeat = pct(c.repeat, c.customers);
    const repeatBefore = pct(cp.repeat, cp.customers);
    const refunds = pct(o.byStatus.refunded, o.all);
    const refundsBefore = pct(op.byStatus.refunded, op.all);
    const optionName = (r: (typeof x.options)[number]) => [r.colour?.[lang], r.size].filter(Boolean).join(" / ");
    const valueRow = (r: Row, label: string, sub?: string) => ({ label, value: r.amount, shown: money(r.amount), sub });
    return (
      <div key="sales" className="rp-sec rp-reveal">
        <Card info={s.sales} size={4} side={badge(f.net, fp.net)}>
          <Big>
            <Money value={f.net} currency={cur} />
          </Big>
          <Spark values={x.days.map((v) => v.sales)} days={days} show={money} label={s.sales.title} lang={lang} />
        </Card>
        <Card info={s.orders} size={4} side={badge(o.all, op.all)}>
          <Big>
            <Count n={o.all} />
          </Big>
          <Spark values={x.days.map((v) => v.orders)} days={days} show={(v) => s.ordersN(v)} label={s.orders.title} lang={lang} />
        </Card>
        <Card info={s.average} size={4} side={badge(f.average, fp.average)}>
          <Big>
            <Money value={f.average} currency={cur} />
          </Big>
          {/* each day's average sold order, by the one rule (storeNumbers.ts divFils: half a fils up) */}
          <Spark values={x.days.map((v) => (v.sold ? fromFils(divFils(toFils(v.sales), v.sold)) : 0))} days={days} show={money} label={s.average.title} lang={lang} />
        </Card>
        <Card info={s.repeat} size={4} side={badge(repeat, repeatBefore)}>
          <RateBlock value={repeat} labels={s.repeatItems} a={c.repeat} b={c.customers} tone="good" />
        </Card>
        <Card info={s.refund} size={4} side={badge(refunds, refundsBefore, true)}>
          <RateBlock value={refunds} labels={s.refundItems} a={o.byStatus.refunded} b={o.all} tone="bad" />
        </Card>
        <Recovery lang={lang} period={period} />
        <Card info={s.salesByChannel} size={activityOn ? 5 : 4}>
          <List rows={x.salesByChannel.map((r) => valueRow(r, channelName(r.key), s.ordersN(r.orders)))} empty={s.noData} />
        </Card>
        {activityOn && <ReportsActivity data={activity} lang={lang} start="hours" help={<InfoTip info={s.peak} />} campaignsHref="/marketing/campaigns" />}
        <Card info={s.topProducts} size={4}>
          <List rows={x.products.slice(0, SECTION_TOP).map((r) => valueRow(r, r.key, s.units(r.orders)))} empty={s.noData} />
        </Card>
        <Card info={s.promotions} size={4}>
          <List rows={x.promotions.map((r) => valueRow(r, promotionName(r.key, lang), s.ordersN(r.orders)))} empty={s.noData} />
        </Card>
        <Card info={s.options} size={4}>
          <List rows={x.options.slice(0, SECTION_TOP).map((r) => valueRow(r, `${r.name} · ${optionName(r)}`, s.units(r.orders)))} empty={s.noData} />
        </Card>
        <Card info={s.categories} size={4}>
          <List rows={x.categories.map((r) => valueRow(r, r.key ? shownCategory(r.key, cats, lang) : s.otherCategory, s.ordersN(r.orders)))} empty={s.noData} />
        </Card>
        <Card info={s.brands} size={4}>
          <List rows={x.brands.map((r) => valueRow(r, r.key, s.ordersN(r.orders)))} empty={f.orders && !x.brands.length ? s.noBrands : s.noData} />
        </Card>
      </div>
    );
  }

  /* the orders section */
  const perCustomer = x.customers ? Math.round((x.customerOrders / x.customers) * 10) / 10 : 0;
  const perCustomerBefore = xp.customers ? Math.round((xp.customerOrders / xp.customers) * 10) / 10 : 0;
  const cancelBefore = op.cancelRate;
  const st = ordersCopy[lang].statuses;
  const WAYS: Way[] = ["dukkan", "own", "pickup", "nothing", "none"];
  const WAITING: StatusKey[] = ["pending", "review", "processing"];
  const countRow = (label: string, v: number, all: number) => ({ label, value: v, shown: `${v.toLocaleString("en-US")} · ${Math.round(pct(v, all))}%` });
  return (
    <div key="orders" className="rp-sec rp-reveal">
      <Card info={s.perCustomer} size={4} side={badge(perCustomer, perCustomerBefore)}>
        <Big note={<small className="rp-note">{s.perCustomerFrom(x.customerOrders, x.customers)}</small>}>
          <span dir="ltr">
            <AnimatedNumber value={perCustomer} decimals={Number.isInteger(perCustomer) ? 0 : 1} />
          </span>
          <small> {s.orderUnit(perCustomer)}</small>
        </Big>
      </Card>
      <Card info={s.noCourier} size={4} side={badge(x.noCourier, xp.noCourier, true)}>
        <Big
          tone={x.noCourier ? "bad" : undefined}
          note={
            x.noCourier ? (
              <Link href="/orders" className="rp-btn rp-btn--ghost rp-btn--sm">
                {s.openOrders}
              </Link>
            ) : undefined
          }
        >
          <Count n={x.noCourier} />
          <small> {s.orderUnit(x.noCourier)}</small>
        </Big>
      </Card>
      <Card info={s.cancel} size={4} side={badge(o.cancelRate, cancelBefore, true)}>
        <RateBlock value={o.cancelRate} labels={s.cancelItems} a={o.byStatus.cancelled} b={o.all} tone="bad" />
      </Card>
      <Card info={s.ordersByChannel} size={4}>
        <List rows={x.ordersByChannel.map((r) => countRow(channelName(r.key), r.orders, o.all))} empty={s.noData} />
      </Card>
      <Card info={s.ways} size={4}>
        <List rows={WAYS.map((k) => countRow(s.wayNames[k], x.ways[k], o.all))} empty={s.noData} />
      </Card>
      <Card info={s.pending} size={4}>
        <List rows={WAITING.map((k) => ({ label: st[k], value: o.byStatus[k], shown: o.byStatus[k].toLocaleString("en-US") }))} empty={s.noData} />
      </Card>
    </div>
  );
}

/** «معدل استرجاع السلات المتروكة»: the signed-in store's carts (the server keeps them, GET /api/abandoned-carts), for the
    last 7 or 30 days; a store not signed in (and the tour) keeps none, and says so */
function Recovery({ lang, period }: { lang: Lang; period: number }) {
  const s = reportsCopy[lang].sec;
  const range = period === 0 ? 0 : 1;
  const carts = useCartSums(range);
  const thirty = period !== 0 && period !== 1;
  return (
    <Card info={s.recovery} size={4} side={thirty && carts.on ? <span className="rp-chip">{s.last30}</span> : undefined}>
      {!carts.on ? (
        <EmptyState compact icon="carts" hint={s.cartsOff} className="rp-sc-empty" />
      ) : carts.sums ? (
        <RateBlock value={carts.sums.recovered} labels={s.recoveryItems} a={carts.sums.recoveredCarts} b={carts.sums.count} tone="good" />
      ) : carts.failed ? (
        <EmptyState compact icon="carts" hint={s.cartsFailed} className="rp-sc-empty" />
      ) : (
        <div className="rp-bigbox" aria-busy="true">
          <span className="rp-ph" />
        </div>
      )}
    </Card>
  );
}
