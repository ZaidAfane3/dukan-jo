"use client";

import Link from "next/link";
import { demoActive } from "./demoSandbox";
import { askPlanHref, FEATURE_NAMES, type PlanId } from "./plans";
import { usePlan } from "./planClient";
import { LockIcon, PlanLock, planLockWords } from "./PlanLock";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { EmptyState } from "./dash/EmptyState";
import { GooeyMenu, Select } from "./dash/Select";
import { brandName } from "./content";
import { type Product } from "./records";
import { merchantCall, onServer } from "./merchantApi";
import { useKind } from "./store/memory";
import { useStoreVisits } from "./storeVisits";
import { type VisitStats } from "./visitStats";
import { ordersCopy } from "./ordersContent";
import { periodSpans, salesSeries, sharesOf, type CountedOrder, type PayKey, type Period } from "./storeNumbers";
import { jordanDayKey, jordanDayStart, jordanParts, dateText } from "./jordanTime";
import { useStoreOrders, type StoreOrders } from "./useStoreOrders";
import { usePageTitle } from "./pageTitle";
import { Change, changeOf, pointed } from "./reportBits";
import { merchantMoney, jodText, MERCHANT_MONEY } from "./moneyText";
import { usePublicSettings } from "./platformPublic";
import { countNum } from "./arCount";
import { reportsCopy } from "./reportsContent";
import { PaymentMark } from "./PaymentMethodIcon";
import { activityData, ReportsActivity, Seg } from "./ReportsActivity";
import { ReportSections, SECTION_TABS, type SectionTab } from "./ReportSections";
import { bestSellers, monthEnded, monthOf, monthsOfPeriod, monthsStatus, pageFigures, previousPeriod, periodFigures, SETTLE_MS, type MonthState, type PageFigures } from "./closedMonths";
import { browserSource } from "./tourClosedMonths";
import { ReportsPanels, TwoTone, type PanelKind } from "./ReportsPanels";
import type { ReportInputs } from "./reportFiles";
import { cutNote } from "./orderCut";
import { Jod } from "./Jod";
import { PAY_WORDS, PAY_UNKNOWN } from "./orderWords";
import { HelpTip } from "./reportCards";

/* ====================================================================
   The Reports page (Reports.tsx), as in the owner's mock-up: the heading
   with the period, the 4 figures, daily sales, payment methods, «نشاط متجرك» and best sellers, all from the store's
   own orders, products and visits. «إدارة التقارير» / «إنشاء تقرير» open side panels (ReportsPanels.tsx). Styled by
   components/reports.css. The older section reports stay at /reports?section=… (OldReports.tsx).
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
  const [said, setHover] = useState<number | null>(null);
  /* this Jordan month's net sales day by day, and last month's (any day of it: its 15th) */
  const today = jordanParts(now.getTime());
  const thisMonth = picked ? picked.cur.map((d) => d.sales) : salesSeries(orders, now, "daily").sales;
  const lastMonth = picked ? picked.prev.map((d) => d.sales) : salesSeries(orders, jordanDayStart(today.y, today.m - 1, 15), "daily").sales;
  const curName = picked ? picked.curName : w.thisMonth;
  const prevName = picked ? picked.prevName : w.lastMonth;
  /* this month's line stops at today (a picked period's days end where its figures do) */
  const shown = picked ? thisMonth : thisMonth.slice(0, today.d);
  const hover = pointed(said, shown.length);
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
  const money = (v: number) => jodText(v, lang, MERCHANT_MONEY);
  const dayName = (i: number) => dateText(picked ? (picked.cur[i]?.day ?? 0) : jordanDayStart(today.y, today.m, i + 1), lang, "dayMonth");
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
                {/* a shorter month before has no such day (31 December beside November): no made-up 0.00 */}
                {hover < lastMonth.length && (
                  <span>
                    {prevName}: {money(lastMonth[hover])}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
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
  const shares = sharesOf(parts.map((x) => p[x.k].count));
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
      <h2 style={{ marginBottom: 14 }}>
        <HelpTip info={{ title: w.payments, desc: w.paymentsNote }} />
        {w.payments}
      </h2>
      <div className="rp-pay">
        <div className="rp-ring" style={{ background: `conic-gradient(${ring})` }}>
          <div>
            <div>
              <b>{countNum(total)}</b>
              {/* the noun its number takes: "1 order", «33 طلبًا» */}
              <small>{w.ordersUnit(total)}</small>
            </div>
          </div>
        </div>
        <div className="rp-paylist">
          {parts.map(({ k, color }, i) => (
            <div key={k}>
              <i style={{ background: color }} />
              {k === "none" ? PAY_UNKNOWN[lang] : <PaymentMark method={k} name={PAY_WORDS[k][lang]} short={ordersCopy[lang].cashShort} />}
              <b dir="ltr">{shares[i]}%</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* «الأكثر مبيعًا»: the period's top 5 products by units sold (the period's figures: closedMonths.ts bestSellers), with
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
                  <b>{countNum(t.qty)}</b>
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
const closedDay = (t: number, lang: "ar" | "en") => dateText(t, lang, "day");

/* a card still waiting for the period's figures: its title over a grey block */
function WaitCard({ title, className, style }: { title: string; className: string; style?: React.CSSProperties }) {
  return (
    <section className={`rp-card rp-wait ${className}`} style={style} aria-busy="true">
      <h2 style={{ marginBottom: 14 }}>{title}</h2>
      <span className="rp-ph" />
    </section>
  );
}

export function ReportsOverview({ lang }: { lang: "ar" | "en" }) {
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

  /* the store's name, for its files */
  const setup = useKind("setup");
  /* the orders are loading, or the period's figures are */
  const loading = data.state === "loading" || (!shown && !figuresFailed);
  /* the note when not every store order could be read (components/orderCut.ts) */
  const cut = cutNote(data.cutBefore, lang);
  /* what a report's file is made from, read at the moment he makes it; nothing while his orders (or, signed in, his
     visits) are still loading, so a file is never made of numbers that aren't there yet */
  const inputs = (): ReportInputs | null => (data.state !== "ready" || (visits.on && !visits.loaded) || setup.state === "loading" ? null : {
    lang,
    orders: data.orders,
    products: data.products,
    visits: visits.stats,
    signedIn: visits.on,
    tour: demoActive(),
    storeName: setup.value.name,
    now: new Date(),
    cutBefore: data.cutBefore,
  });

  const kf = kpiFigures;
  const kpis: { icon: keyof typeof ICON; label: string; node: React.ReactNode; money?: boolean; delta: number | null }[] = kf
    ? [
        { icon: "trend", label: w.kpis[0], node: merchantMoney(kf.sales.value), money: true, delta: kf.sales.delta },
        { icon: "orders", label: w.kpis[1], node: countNum(kf.orders.value), delta: kf.orders.delta },
        {
          icon: "eye",
          label: w.kpis[2],
          /* visits are counted only for a signed-in store; while they load, a grey block */
          node: kf.visits ? countNum(kf.visits.value) : visits.on && !visits.loaded ? <span className="rp-ph" /> : <span title={w.visitsOff}>-</span>,
          delta: kf.visits?.delta ?? null,
        },
        { icon: "users", label: w.kpis[3], node: countNum(kf.customers.value), delta: kf.customers.delta },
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
      {/* The heading on one line (owner, 20 Dec 2026, with the create button's drop-down): «التقارير» and whether the period is saved, then the period and «+ إنشاء تقرير ▾»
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
                          {k.money ? <Jod num={k.node} lang={lang} /> : k.node}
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
