/* The report files' columns (owner, 19 Dec 2026): every column a report file can have, for each of the nine file types
   the merchant makes on the Reports page («إنشاء تقرير», components/ReportsPanels.tsx), and the ONE function that gives
   each column's value. The CSV and the PDF (components/reportFiles.ts) are both made from here, so the two can never
   disagree, and the merchant ticks the columns he wants for each saved report.

   Each column has: an id (kept with the saved report, so never renamed), its Arabic and English name, its kind (how its
   cell is written), which file it belongs to, `on` (in «نظرة سريعة» / Quick look, the short ready-made set a new report
   starts on: components/reportPicker.ts), `legacy` (one of the columns the file had before the picker: a report saved
   before then, with no columns of its own, keeps exactly these), `step1` (it needs data step 1 of the rebuild keeps:
   hidden until components/orderFacts.ts STEP1_DATA is on) and `sum` (added up on the file's "Total" line).

   Rules every file keeps (owner):
   - Never a customer's phone, address or email, even masked. A customer is his name; abandoned carts have no city.
   - Money in JOD to the fils, added up in whole fils, never rounded on the way.
   - Days are Jordan days (Asia/Amman), whatever the browser's time zone.
   - Sales, discounts, net sales, delivery fees, what customers were charged, cost of goods and profit come from the
     wrappers in "MERGE: re-point" below and nowhere else.

   No React and no browser APIs: the files and the tests read it the same way. */

import { rateText, type ObjectionDecision, type ObjectionReason } from "./commission";
import { buildStatement, type CommissionStatement, type PaymentEntryKind, type StatementOrder, type StatementPayment, type StatementState } from "./commissionStatement";
import { dateLocale } from "./content";
import { merchantMoney, roundFils } from "./moneyText";
import { cancelDate, deliveryWaived, lineCostAtSale, paidDate, refundDate, STEP1_DATA, stepsOf } from "./orderFacts";
import { ordersCopy } from "./ordersContent";
import type { Product } from "./records";
import { storeToday } from "./records";
import { commissionEntries, commissionIn, orderCommissionOf, owesCommission, profitIn, promotionName, promotionNames, summaryFigures, wayOf, type OrderCommission } from "./sectionNumbers";
import { collectInPeriod, customerKey, customerTotals, divFils, freeDeliveryEntries, fromFils, inventoryReport, isSale, isTestOrder, orderAt, orderSplit, ordersReport, orderVat, paymentsReport, periodSpans, placedOrders, ratePercent, refundsIn, saleEntries, salesFigures, saleState, soldIn, toFils, type CountedOrder, type Period, type SalesFigures, type Span } from "./storeNumbers";
import { dayNumberOfKey, dayNumberStart, jordanDayKey, jordanDayNumber, jordanDays, JORDAN_TZ, keyOfDayNumber } from "./jordanTime";
import { VISITS_DAYS_KEPT, type VisitStats } from "./visitStats";

export type Lang = "ar" | "en";

/** An order as the files read it: the Orders page's (components/useStoreOrders.ts StoreOrderRow), with what the server
    sends about Bastah's commission, Bastah Ship's speed and his own courier's option */
/* `placed`: when the order was really made, kept only when it counts from a later moment (`created`: its first save to
   the server came after the month it was made in had closed or ended: storeOrderRows.ts savedLate, C6); the files show
   this one as its time placed, with a "saved late" mark */
export type ReportOrder = CountedOrder & OrderCommission & { ship?: { level?: string }; speedName?: { en: string; ar: string }; placed?: number };

/** An abandoned cart as the files read it (GET /api/abandoned-carts, server/storeCarts.ts CartRow): never its contact */
export type ReportCart = {
  name: string;
  lines: { name: string; qty: number; size?: string }[];
  total: number;
  updatedAt: number;
  reminders: number;
  remindedAt: number | null;
  recovered: boolean;
  order: number | null;
  recoveredAt: number | null;
};

/* ============================== the period: Jordan days ============================== */

/** The moment a Jordan day (yyyy-mm-dd) starts (components/jordanTime.ts) */
export const jordanMidnight = (day: string): number => dayNumberStart(dayNumberOfKey(day) ?? 0);

/** A Jordan day `n` days after `day` */
export const addDays = (day: string, n: number): string => keyOfDayNumber((dayNumberOfKey(day) ?? 0) + n);

/** A file's rows are Jordan days up to this many; a longer period has one row per month (owner, 19 Dec 2026: never a
    silent cut), and the file says so in a line above its table */
export const DAY_ROWS_MAX = 400;

/** A report period: its first and last Jordan day, its span, and its rows (`days`): each Jordan day (yyyy-mm-dd), or each
    month (yyyy-mm, `monthly`) when it has more than DAY_ROWS_MAX days, with the span each row covers. The rows cover
    the whole span, so they always add up to it. */
export type ReportPeriod = { from: string; to: string; span: Span; days: { day: string; span: Span }[]; monthly: boolean };

/** A saved report's period (components/storeNumbers.ts Period: the last 7 or 30 days, this month, any month, quarter or
    year, or a custom range; storeNumbers.ts periodSpans, the one rule the Reports page uses too) as its rows */
export function reportPeriod(p: Period, now: Date): ReportPeriod {
  const { span } = periodSpans(p, now);
  const all = jordanDays(span, Infinity);
  const head = { from: jordanDayKey(span.from), to: jordanDayKey(Math.max(span.from, span.to - 1)), span };
  if (all.length <= DAY_ROWS_MAX) return { ...head, days: all.map((d) => ({ day: keyOfDayNumber(d.day), span: { from: d.from, to: d.to } })), monthly: false };
  const months: { day: string; span: Span }[] = [];
  for (const d of all) {
    const key = keyOfDayNumber(d.day).slice(0, 7);
    const last = months[months.length - 1];
    if (last && last.day === key) last.span.to = d.to;
    else months.push({ day: key, span: { from: d.from, to: d.to } });
  }
  return { ...head, days: months, monthly: true };
}

/** The orders each row of the period needs, found in one pass (owner, 19 Dec 2026: a file is built in O(orders + rows),
    never by reading every order again for each day): every order goes into each row one of its own moments falls in (it
    was placed, it became a sale, a later refund or sale again, its commission began or was given back). A row's figures
    read only its own orders, and every figure counts an order only by one of those moments, so a row's figures are the
    same as over all the orders. */
export function rowOrders(x: Pick<Ctx, "orders" | "period" | "rateBp">): ReportOrder[][] {
  const rows = x.period.days;
  const out: ReportOrder[][] = rows.map(() => []);
  const { from, to } = x.period.span;
  const rowOf = (t: number): number => {
    if (!(t >= from && t < to)) return -1;
    let lo = 0;
    let hi = rows.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (rows[mid].span.from <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  for (const o of x.orders) {
    const at = new Set<number>();
    const add = (t: number) => {
      const i = rowOf(t);
      if (i >= 0) at.add(i);
    };
    add(o.created);
    for (const e of saleEntries(o)) add(e.at);
    for (const e of commissionEntries(o, x.rateBp, "sold")) add(e.at);
    for (const i of at) out[i].push(o);
  }
  return out;
}

/* ============================== the money: the Reports page's own functions ==============================
   The money figures every file reads, each the one shared function the dashboard and the Reports page read
   (storeNumbers.ts salesFigures and orderSplit, sectionNumbers.ts summaryFigures, commissionIn and orderCommissionOf),
   so a file can never disagree with a screen: gross − discounts = net; net + delivery = charged; profit = net − cost of
   goods − commission − free delivery he paid for (sales with no known cost left out). A day's sales are on the day the
   order became a sale (storeNumbers.ts salesDay), like everywhere. */

const inSpan = (o: Pick<CountedOrder, "created">, s: Span) => o.created > 0 && o.created >= s.from && o.created < s.to;

export type SalesSplit = {
  /** orders that count as sales (saleState "sale") */
  sold: number;
  gross: number;
  discounts: number;
  net: number;
  delivery: number;
  /** total charged to customers: net + delivery */
  charged: number;
  /** what customers were charged, by way to pay (adds up to `charged`) */
  pay: Record<"cash" | "cliq" | "card" | "none", number>;
  /** orders still on their way (saleState "expected") and their net sales (as the Reports page says them) */
  onWay: { orders: number; amount: number };
  /** cost of goods of the lines with a cost saved at sale, and the units whose cost is not known */
  cogs: number;
  cogsUnknown: number;
  /** free delivery he paid for (the fees free delivery discounts waived on the sold orders) */
  free: number;
  /** sold orders added by hand with only a total (no product lines) */
  handTotalOnly: number;
  /** the sales tax inside the net sales; null when no sold line kept a rate */
  vat: number | null;
};

/** The sales split of the sales in `span` (storeNumbers.ts salesFigures) */
export function salesSplit(orders: ReportOrder[], products: Product[], span: Span): SalesSplit {
  return splitOf(salesFigures(orders, products, span));
}

function splitOf(s: SalesFigures): SalesSplit {
  return {
    sold: s.orders,
    gross: s.gross,
    discounts: s.discounts,
    net: s.net,
    delivery: s.delivery,
    charged: s.charged,
    pay: s.byPay,
    onWay: { orders: s.expected.orders, amount: s.expected.sales },
    cogs: s.cogs,
    cogsUnknown: s.cogsUnknown,
    free: s.freeDelivery,
    handTotalOnly: s.totalOnly,
    vat: s.vat,
  };
}

/** The profit of the sales in `span` (sectionNumbers.ts profitIn, as the Summary shows it): the orders whose every cost
    is known; 0 when none is */
export function salesProfit(orders: ReportOrder[], _products: Product[], span: Span, rateBp: number): number {
  return fromFils(profitIn(orders, span, rateBp).profit);
}

/** Bastah's commission of the sales in `span`, on the day each became a sale (sectionNumbers.ts commissionIn "sold", as
    the Summary counts it), so a day's sales, costs and profit stay on one line */
export function salesCommission(orders: ReportOrder[], span: Span, rateBp: number): number {
  return commissionIn(orders, span, rateBp, "sold").fee;
}

export type OrderMoney = { gross: number; discount: number; net: number; delivery: number; charged: number };

/** One order's gross sales, discount, net sales, delivery fee and total (storeNumbers.ts orderSplit), so gross − discount
    + delivery = total, exactly */
export function orderMoney(o: ReportOrder): OrderMoney {
  const m = orderSplit(o);
  return { gross: fromFils(m.gross), discount: fromFils(m.discounts), net: fromFils(m.net), delivery: fromFils(m.delivery), charged: fromFils(m.total) };
}

/** One order's cost of goods from the cost each line kept when it was sold (orderFacts.ts lineCostAtSale), or null when
    any line's cost is not known (or it was added by hand with only a total). Today's product cost is never used. */
export function orderCostOfGoods(o: ReportOrder): number | null {
  const lines = o.items ?? [];
  if (!lines.length) return null;
  let f = 0;
  for (const line of lines) {
    const cost = lineCostAtSale(line);
    if (cost === null) return null;
    f += toFils(cost) * line.qty;
  }
  return fromFils(f);
}

/** «متوسط الطلب»: net sales ÷ sold orders, in whole fils (half a fils up), as salesFigures' average */
export const averageSoldOrder = (net: number, sold: number): number => (sold > 0 ? fromFils(divFils(toFils(net), sold)) : 0);

/* ============================== the columns ============================== */

/** How a cell is written: text as it is, a whole count, money ("22.00", no thousands comma), a percent ("12.5%"), a
    Jordan day ("19 December 2026"), a date ("19 Dec 2026") or a date and time ("19 Dec 2026, 14:05") */
export type Kind = "text" | "count" | "money" | "percent" | "day" | "date" | "datetime";
export type Raw = string | number | null;

/** What a file's rows are made from */
export type FileInput = {
  lang: Lang;
  orders: ReportOrder[];
  products: Product[];
  /* the server's visit numbers; null when visits are not counted (not signed in, the tour) */
  visits: VisitStats | null;
  /* the abandoned carts of the period; null when they are not kept for this store (not signed in) */
  carts: ReportCart[] | null;
  /* instead of the carts: why the file has none (the server keeps them for the fixed periods only) */
  cartsNote?: string;
  /* each product's stock at the end of the period (server/reportData.ts stockAt), by its id; undefined: not read (the
     tour, whose stock never changed: as it is now) */
  stockAtEnd?: Record<number, number | null>;
  /* the commission statement of the period; null when there is none (not signed in and not the tour) */
  statement: CommissionStatement | null;
  /* Bastah's commission rate for this store now, for orders that kept none (sectionNumbers orderCommissionOf) */
  rateBp: number;
  now: Date;
};

export type Ctx = FileInput & { period: ReportPeriod; t: (ar: string, en: string) => string };

export type Column<R> = {
  id: string;
  ar: string;
  en: string;
  kind: Kind;
  /* words added to its name in this file (an estimate in it) */
  more?: (rows: R[], x: Ctx) => string;
  on?: true;
  legacy?: true;
  step1?: true;
  sum?: true;
  /* read at the end of the period (a snapshot: the orders placed in it as they stood at its end, or the stock then):
     a quarter or a year made of saved months never adds the months' values up; it shows its own end, as it stood at
     the end of its last month (components/closedMonths.ts periodEnd) */
  end?: true;
  /* not a sum, but read off the whole period's row (FileDef.total) on the "Total" line: an average over the span */
  whole?: true;
  value: (r: R, x: Ctx) => Raw;
  /* the "Total" line's value when it is not a plain sum (an average, a rate) */
  total?: (rows: R[], x: Ctx) => Raw;
};

/** One file type: its columns, its rows, whether it ends on a "Total" line, and (the commission statement) lines above
    and below the table and tables after it */
export type FileDef<R> = {
  section: number;
  columns: Column<R>[];
  /* "untracked": not kept for this store; { note }: the one line the file has instead of rows */
  rows: (x: Ctx) => R[] | "untracked" | { note: string };
  totals?: boolean;
  /* the "Total" line as one row of the whole period, worked out by the same function over the whole span (the one the
     Reports page reads), never added up from the rows */
  total?: (x: Ctx) => R;
  extras?: (x: Ctx) => { top: [string, string][]; bottom: [string, string][]; more: { title: string; rows: string[][] }[] };
};

const col = <R,>(c: Column<R>) => c;

/* ---------- words the cells use ---------- */

const statusName = (s: CountedOrder["status"], lang: Lang) => ordersCopy[lang].statuses[s];
const PAY_NAMES = { cash: ["الدفع عند الاستلام", "Cash on delivery"], cliq: ["كليك", "CliQ"], card: ["بطاقة", "Card"], none: ["غير مسجّلة", "Not recorded"], bank: ["تحويل بنكي", "Bank transfer"] } as const;
const payName = (k: keyof typeof PAY_NAMES, x: Ctx) => x.t(PAY_NAMES[k][0], PAY_NAMES[k][1]);
const WAY_NAMES = { dukkan: ["شحن بسطة", "Bastah Ship"], own: ["مندوبك الخاص", "Your own courier"], pickup: ["استلام من المتجر", "Pickup from the store"], nothing: ["لا شيء للتوصيل", "Nothing to deliver"], none: ["لم تُختر بعد", "Not chosen yet"] } as const;
const LEVEL_NAMES: Record<string, readonly [string, string]> = { standard: ["عادي", "Standard"], express: ["سريع", "Express"], sameDay: ["في نفس اليوم", "Same day"] };
const STATE_NAMES: Record<StatementState, readonly [string, string]> = {
  due: ["مستحقة", "Due"],
  late: ["متأخرة", "Late"],
  paid: ["مدفوعة", "Paid"],
  held: ["معلّقة: اعتراض مفتوح", "Set aside: objection open"],
  waived: ["أُلغيت العمولة", "Commission waived"],
  back: ["أُعيدت العمولة: أُرجع أو أُلغي أو لم يعد موصلًا", "Commission back: refunded, cancelled or moved back"],
};
const REASON_NAMES: Record<ObjectionReason, readonly [string, string]> = {
  cancelled: ["الطلب أُلغي", "Order was cancelled"],
  returned: ["الطلب أُرجع", "Order was returned"],
  not_delivered: ["لم يُسلَّم", "Not delivered"],
  wrong_amount: ["المبلغ غير صحيح", "Wrong amount"],
  other: ["سبب آخر", "Other"],
};
const DECISION_NAMES: Record<ObjectionDecision | "open", readonly [string, string]> = {
  open: ["قيد المراجعة", "Under review"],
  waive: ["أُلغيت العمولة", "Commission waived"],
  correct: ["صُحّح المبلغ", "Amount corrected"],
  keep: ["تبقى كما هي", "Kept as it is"],
};
const pair = (x: Ctx, p: readonly [string, string]) => x.t(p[0], p[1]);

/* ============================== 1. Sales (one row per day) ============================== */

type SalesRow = {
  day: string;
  m: SalesSplit;
  commission: number;
  /* of it: Bastah's answers given that day to objections (waived or corrected commission), whichever day the order was */
  answers: number;
  /* the cost rows of the Summary (sectionNumbers.ts summaryFigures): cost of goods less the goods coming back, the goods
     coming back, free delivery he paid for, the sales tax given back with refunds and the sales tax due (null: no
     order kept a rate), and their total */
  cogs: number;
  cogsBack: number;
  free: number;
  vatRefunds: number;
  vatDue: number | null;
  costs: number;
  profit: number;
  /* «مبيعات بتكلفة غير معروفة (خارج الربح)»: the net sales after refunds of the orders with a cost not known, left out of
     the profit (net sales after refunds − this − total costs = profit, exactly: sectionNumbers.ts profitIn) */
  unknownCost: number;
  refunds: { count: number; amount: number; net: number };
  afterRefunds: number;
  /* some of its free delivery is an estimate (his own courier); `costsEstimated`: some inside its total costs and profit
     (only the orders whose every cost is known: sectionNumbers.ts profitIn) */
  estimated: boolean;
  costsEstimated: boolean;
};

/** One row of the Sales file: the Summary's figures of `span` over `orders` (sectionNumbers.ts summaryFigures, the one
    function), so net sales after refunds − sales with unknown cost − total costs = profit on every row and the Total, as
    on the Summary. `asOf`: the end of the file's whole period, the moment its orders still on their way are read at
    (R22: so the day rows add up to the Total) */
function salesRow(day: string, orders: ReportOrder[], products: Product[], span: Span, rateBp: number, asOf: number): SalesRow {
  const s = summaryFigures(orders, products, span, rateBp, { asOf, wallet: false });
  return {
    day,
    m: splitOf(s.figures),
    commission: s.commission.fee,
    answers: s.commission.adjusted,
    cogs: s.cogs,
    cogsBack: s.cogsBack,
    free: s.freeDelivery,
    vatRefunds: s.refunds.vat,
    vatDue: s.vat,
    costs: s.costs,
    profit: s.profit,
    unknownCost: s.unknownCost,
    refunds: s.refunds,
    afterRefunds: s.afterRefunds,
    estimated: s.estimated,
    costsEstimated: s.costsEstimated,
  };
}

function salesRows(x: Ctx): SalesRow[] {
  const by = rowOrders(x);
  return x.period.days.map(({ day, span }, i) => salesRow(day, by[i], x.products, span, x.rateBp, x.period.span.to));
}

/* free delivery with his own courier is an estimate (owner): said in the column's name when the file has some */
const ESTIMATED: readonly [string, string] = [" (تقديري لمندوبك الخاص)", " (estimated for your own courier)"];

const SALES: FileDef<SalesRow> = {
  section: 0,
  totals: true,
  rows: salesRows,
  total: (x) => salesRow("", x.orders, x.products, x.period.span, x.rateBp, x.period.span.to),
  columns: [
    col<SalesRow>({ id: "day", ar: "اليوم", en: "Day", kind: "day", on: true, legacy: true, value: (r) => r.day }),
    col<SalesRow>({ id: "sold", ar: "الطلبات المباعة", en: "Sold orders", kind: "count", on: true, sum: true, value: (r) => r.m.sold }),
    col<SalesRow>({ id: "gross", ar: "إجمالي المبيعات (المنتجات)", en: "Gross sales (products)", kind: "money", legacy: true, sum: true, value: (r) => r.m.gross }),
    col<SalesRow>({ id: "discounts", ar: "خصومات المنتجات", en: "Product discounts", kind: "money", legacy: true, sum: true, value: (r) => r.m.discounts }),
    col<SalesRow>({ id: "net", ar: "صافي المبيعات (المنتجات)", en: "Net sales (products)", kind: "money", on: true, legacy: true, sum: true, value: (r) => r.m.net }),
    col<SalesRow>({ id: "delivery", ar: "رسوم التوصيل", en: "Delivery fees", kind: "money", sum: true, value: (r) => r.m.delivery }),
    col<SalesRow>({ id: "charged", ar: "إجمالي ما دفعه العملاء", en: "Total charged to customers", kind: "money", on: true, sum: true, value: (r) => r.m.charged }),
    col<SalesRow>({ id: "cash", ar: "الدفع عند الاستلام", en: "Cash", kind: "money", sum: true, value: (r) => r.m.pay.cash }),
    col<SalesRow>({ id: "cliq", ar: "كليك", en: "CliQ", kind: "money", sum: true, value: (r) => r.m.pay.cliq }),
    col<SalesRow>({ id: "card", ar: "بطاقة", en: "Card", kind: "money", sum: true, value: (r) => r.m.pay.card }),
    col<SalesRow>({ id: "payNone", ar: "طريقة دفع غير مسجّلة", en: "Way to pay not recorded", kind: "money", sum: true, value: (r) => r.m.pay.none }),
    col<SalesRow>({ id: "onWayCount", end: true, ar: "طلبات في الطريق في نهاية الفترة", en: "Still on the way at the end of the period (orders)", kind: "count", sum: true, value: (r) => r.m.onWay.orders }),
    col<SalesRow>({ id: "onWayAmount", end: true, ar: "قيمة الطلبات في الطريق في نهاية الفترة (صافي المبيعات)", en: "Still on the way at the end of the period (net sales)", kind: "money", sum: true, value: (r) => r.m.onWay.amount }),
    col<SalesRow>({ id: "commission", ar: "عمولة بسطة (كل الطلبات)", en: "Bastah commission (all orders)", kind: "money", sum: true, value: (r) => r.commission }),
    /* already inside the commission column: an answer is on the day Bastah gave it, never on the order's own day */
    col<SalesRow>({ id: "commissionAnswers", ar: "منها ردود بسطة على اعتراضات", en: "Of which Bastah's answers to objections", kind: "money", sum: true, value: (r) => r.answers }),
    /* the orders whose every cost is known (the others are in «مبيعات بتكلفة غير معروفة»), less the cost of goods coming
       back on a refund's day (the next column) */
    col<SalesRow>({ id: "cogs", ar: "تكلفة البضاعة", en: "Cost of goods", kind: "money", sum: true, value: (r) => r.cogs }),
    col<SalesRow>({ id: "cogsBack", ar: "منها بضاعة مرتجعة", en: "Of which goods returned", kind: "money", step1: true, sum: true, value: (r) => -r.cogsBack }),
    col<SalesRow>({ id: "cogsUnknown", ar: "قطع تكلفتها غير معروفة", en: "Units with cost unknown", kind: "count", sum: true, value: (r) => r.m.cogsUnknown }),
    col<SalesRow>({ id: "freeDelivery", ar: "توصيل مجاني تحمّلته (كل الطلبات)", en: "Free delivery you paid for (all orders)", kind: "money", step1: true, sum: true, value: (r) => r.free, more: (rows, x) => (rows.some((r) => r.estimated) ? pair(x, ESTIMATED) : "") }),
    /* the sales tax due (a store with a tax number): the tax inside the sales less the tax given back with refunds; 0 on a
       day with none */
    col<SalesRow>({ id: "vatDue", ar: "ضريبة المبيعات المستحقة (كل الطلبات)", en: "Sales tax due (all orders)", kind: "money", step1: true, sum: true, value: (r) => r.vatDue ?? 0 }),
    /* the costs of the orders whose every cost is known (cost of goods + their Bastah commission, free delivery and sales
       tax due; the Commission, Free delivery and Sales tax columns cover every order): net sales after refunds − sales
       with unknown cost − this = profit */
    col<SalesRow>({ id: "costs", ar: "إجمالي التكاليف (طلبات معروفة التكلفة)", en: "Total costs (orders with every cost known)", kind: "money", sum: true, value: (r) => r.costs, more: (rows, x) => (rows.some((r) => r.costsEstimated) ? pair(x, ESTIMATED) : "") }),
    /* from the orders whose every cost is known; the others' net sales after refunds in the next column */
    col<SalesRow>({ id: "profit", ar: "الربح", en: "Profit", kind: "money", on: true, sum: true, value: (r) => r.profit, more: (rows, x) => (rows.some((r) => r.costsEstimated) ? pair(x, ESTIMATED) : "") }),
    col<SalesRow>({ id: "unknownCost", ar: "مبيعات بتكلفة غير معروفة (خارج الربح)", en: "Sales with unknown cost (left out of profit)", kind: "money", sum: true, value: (r) => r.unknownCost }),
    col<SalesRow>({ id: "handTotalOnly", ar: "طلبات يدوية بالمجموع فقط", en: "Hand orders counted by total only", kind: "count", sum: true, value: (r) => r.m.handTotalOnly }),
    /* on the day of the refund, whichever day the order was sold on (a sale stays on its own day: storeNumbers.ts
       refundsIn); an undone refund is put back on the day it was undone */
    col<SalesRow>({ id: "refundsCount", ar: "المرتجعات (عدد)", en: "Refunds (count)", kind: "count", step1: true, sum: true, value: (r) => r.refunds.count }),
    col<SalesRow>({ id: "refundsAmount", ar: "المرتجعات (المبلغ المُعاد مع التوصيل)", en: "Refunds (amount given back, delivery included)", kind: "money", step1: true, sum: true, value: (r) => r.refunds.amount }),
    col<SalesRow>({ id: "refundsNet", ar: "المرتجعات (من صافي المبيعات)", en: "Refunds (of net sales)", kind: "money", step1: true, sum: true, value: (r) => r.refunds.net }),
    col<SalesRow>({ id: "afterRefunds", ar: "صافي المبيعات بعد المرتجعات", en: "Net sales after refunds", kind: "money", step1: true, sum: true, value: (r) => r.afterRefunds }),
    /* the tax inside the net sales (prices include it); 0 on a day with none */
    col<SalesRow>({ id: "vat", ar: "ضريبة المبيعات", en: "VAT", kind: "money", step1: true, sum: true, value: (r) => r.m.vat ?? 0 }),
    /* the sales tax given back with the refunds of the day (on the refund's day) */
    col<SalesRow>({ id: "vatRefunds", ar: "ضريبة المرتجعات", en: "VAT on refunds", kind: "money", step1: true, sum: true, value: (r) => r.vatRefunds }),
  ],
};

/* ============================== 2. Orders (one row per day) ============================== */

type OrdersRow = { day: string; placed: ReportOrder[]; r: ReturnType<typeof ordersReport>; m: SalesSplit; units: number };

/** One row of the Orders file: `span` over `orders`, the orders placed in it read as they stood at `asOf`, the end of
    the file's whole period (R22: one moment for every row and the Total, so the rows add up to it and a closed period
    never changes); `placed` is ordersReport's own list, so the ways of delivery add up to «الطلبات» */
const ordersRow = (day: string, orders: ReportOrder[], products: Product[], span: Span, asOf: number): OrdersRow => {
  const r = ordersReport(orders, span, asOf);
  return { day, placed: placedOrders(orders, span, asOf), r, m: splitOf(salesFigures(orders, products, span, asOf)), units: inventoryReport(products, orders, span).sold };
};

const ORDERS: FileDef<OrdersRow> = {
  section: 1,
  totals: true,
  rows: (x) => {
    const by = rowOrders(x);
    return x.period.days.map(({ day, span }, i) => ordersRow(day, by[i], x.products, span, x.period.span.to));
  },
  total: (x) => ordersRow("", x.orders, x.products, x.period.span, x.period.span.to),
  columns: [
    col<OrdersRow>({ id: "day", ar: "اليوم", en: "Day", kind: "day", on: true, legacy: true, value: (r) => r.day }),
    col<OrdersRow>({ id: "placed", end: true, ar: "الطلبات", en: "Orders placed", kind: "count", on: true, legacy: true, sum: true, value: (r) => r.r.all }),
    col<OrdersRow>({ id: "sold", ar: "المباعة", en: "Sold", kind: "count", on: true, sum: true, value: (r) => r.m.sold }),
    col<OrdersRow>({ id: "delivered", end: true, ar: "تم التوصيل في نهاية الفترة", en: "Delivered at the end of the period", kind: "count", sum: true, value: (r) => r.r.byStatus.delivered }),
    col<OrdersRow>({ id: "cancelled", end: true, ar: "ملغاة في نهاية الفترة", en: "Cancelled at the end of the period", kind: "count", on: true, legacy: true, sum: true, value: (r) => r.r.byStatus.cancelled }),
    col<OrdersRow>({ id: "refunded", end: true, ar: "مسترجعة في نهاية الفترة", en: "Refunded at the end of the period", kind: "count", sum: true, value: (r) => r.r.byStatus.refunded }),
    col<OrdersRow>({ id: "open", end: true, ar: "ما زالت مفتوحة في نهاية الفترة", en: "Still open at the end of the period", kind: "count", sum: true, value: (r) => r.r.byStatus.pending + r.r.byStatus.review + r.r.byStatus.processing + r.r.byStatus.shipping }),
    col<OrdersRow>({ id: "store", end: true, ar: "طلبات المتجر", en: "Store orders", kind: "count", sum: true, value: (r) => r.r.online }),
    col<OrdersRow>({ id: "hand", end: true, ar: "طلبات مضافة يدويًا", en: "Hand-added orders", kind: "count", sum: true, value: (r) => r.r.manual }),
    col<OrdersRow>({ id: "dukkan", end: true, ar: "شحن بسطة", en: "Bastah Ship", kind: "count", sum: true, value: (r) => r.placed.filter((o) => wayOf(o) === "dukkan").length }),
    col<OrdersRow>({ id: "own", end: true, ar: "مندوبك الخاص", en: "Own courier", kind: "count", sum: true, value: (r) => r.placed.filter((o) => wayOf(o) === "own").length }),
    col<OrdersRow>({ id: "pickup", end: true, ar: "استلام من المتجر", en: "Pickup", kind: "count", sum: true, value: (r) => r.placed.filter((o) => wayOf(o) === "pickup").length }),
    col<OrdersRow>({ id: "units", ar: "القطع المباعة", en: "Units sold", kind: "count", sum: true, value: (r) => r.units }),
    col<OrdersRow>({
      id: "average",
      ar: "متوسط الطلب",
      en: "Average sold order",
      kind: "money",
      on: true,
      legacy: true,
      whole: true,
      value: (r) => averageSoldOrder(r.m.net, r.m.sold),
    }),
  ],
};

/* ============================== 3. Order lines (one row per order) ============================== */

/* `o` the order as it is now (its lines, money, customer: never changed by a status move), `a` as it stood at the end
   of the period (R21: status, paid or not, commission, its dates), so re-making a closed period's file later gives the
   same cells */
type LineRow = { o: ReportOrder; a: ReportOrder; m: OrderMoney; at: LineAt };

/** What an Order lines row shows of an order's moves, as it stood just before `end` (R21): its Bastah commission (its
    commission entries before then: sectionNumbers.ts commissionEntries, the Wallet's own; null when it never owed by
    then), whether Bastah's answer to an objection had set it, the free delivery it had cost him, and the day it was
    first delivered, last became a sale (paid), was cancelled or refunded while still so at `end` (from its history
    steps; an order whose history is not known: its kept dates, when before `end`) */
type LineAt = { commission: number | null; answered: boolean; free: boolean; delivered: number | null; paid: number | null; cancelled: number | null; refunded: number | null };

function lineAt(o: ReportOrder, a: ReportOrder, end: number, rateBp: number): LineAt {
  const before = (t: number | null | undefined) => (t != null && t > 0 && t < end ? t : null);
  const es = commissionEntries(o, rateBp, "delivered").filter((e) => e.at < end);
  const fee = es.reduce((n, e) => n + toFils(e.fee), 0);
  const free = freeDeliveryEntries(o).filter((e) => e.at < end).reduce((n, e) => n + e.fils, 0) > 0;
  const steps = stepsOf(o);
  if (!steps?.length) {
    return {
      commission: es.length ? fromFils(fee) : null,
      answered: es.some((e) => e.bp === null),
      free,
      delivered: a.status === "delivered" ? before(o.commissionAt ?? o.doneAt) : null,
      paid: saleState(a) === "sale" ? before(paidDate(o)) : null,
      cancelled: a.status === "cancelled" ? before(cancelDate(o)) : null,
      refunded: a.status === "refunded" ? before(refundDate(o)) : null,
    };
  }
  let delivered: number | null = null;
  let paid: number | null = null;
  let cancelled: number | null = null;
  let refunded: number | null = null;
  let prev: ReportOrder | null = null;
  for (const st of steps) {
    if (st.at >= end) break;
    const cur = { ...o, status: st.status, ...(st.payment !== undefined ? { payment: st.payment } : {}) } as ReportOrder;
    if (st.status === "delivered" && delivered === null) delivered = st.at;
    if (saleState(cur) === "sale" && (prev === null || saleState(prev) !== "sale")) paid = st.at;
    if (st.status === "cancelled" && prev?.status !== "cancelled") cancelled = st.at;
    if (st.status === "refunded" && prev?.status !== "refunded") refunded = st.at;
    prev = cur;
  }
  /* the first delivery as the server counts it (the Wallet's) when known */
  if (delivered !== null && o.commissionAt && o.commissionAt < end) delivered = Math.min(delivered, o.commissionAt);
  return {
    commission: es.length ? fromFils(fee) : null,
    answered: es.some((e) => e.bp === null),
    free,
    delivered,
    paid: saleState(a) === "sale" ? paid : null,
    cancelled: a.status === "cancelled" ? cancelled : null,
    refunded: a.status === "refunded" ? refunded : null,
  };
}

/** Paid or not, as the order stood at the period's end (`r.a`): paid (a sale: money in), to collect (still on its way,
    by the one rule Payments and the Wallet share: storeNumbers.ts collectInPeriod), received then moved back in the
    period (its money is in the period's sales and its move back a refund, so it is not to collect: finding 5 of 20 Dec
    2026), a test order (nothing was charged), or "" for a cancelled or refunded order */
function paidState(r: LineRow, x: Ctx): string {
  const a = r.a;
  if (isTestOrder(a)) return x.t("تجريبي: لم يُحصَّل شيء", "Test: nothing charged");
  const s = saleState(a);
  if (s === "sale") return x.t("مدفوع", "Paid");
  if (s !== "expected") return "";
  const sold = soldIn(r.o, x.period.span);
  return collectInPeriod(true, sold, a) ? x.t("للتحصيل", "To collect") : x.t("استُلم ثم أُعيد (محسوب مرتجعًا)", "Received, then moved back (counted as a refund)");
}

function channelText(o: ReportOrder, x: Ctx): string {
  if (o.channel === 1) return x.t("المتجر", "Store");
  const src = typeof o.source === "number" ? ordersCopy[x.lang].sources[o.source] : "";
  return src ? `${x.t("يدوي", "By hand")} · ${src}` : x.t("يدوي", "By hand");
}

function productsText(o: ReportOrder, x: Ctx): string {
  return (o.items ?? [])
    .map((l) => {
      const opts = [l.size, l.colour ? (x.lang === "ar" ? l.colour.ar || l.colour.en : l.colour.en || l.colour.ar) : ""].filter(Boolean).join("، ");
      return `${l.name}${opts ? ` (${opts})` : ""} × ${l.qty}`;
    })
    .join(" · ");
}

function wayText(o: ReportOrder, x: Ctx): string {
  const way = wayOf(o);
  const name = pair(x, WAY_NAMES[way]);
  const speed = way === "dukkan" ? LEVEL_NAMES[o.ship?.level ?? "standard"] : null;
  const own = way === "own" && o.speedName ? (x.lang === "ar" ? o.speedName.ar || o.speedName.en : o.speedName.en || o.speedName.ar) : "";
  return speed ? `${name} · ${pair(x, speed)}` : own ? `${name} · ${own}` : name;
}

/** The free delivery an order's line shows: what it cost him as the Summary counts it (storeNumbers.ts
    freeDeliveryEntries: a sale's, kept if it went out; none on an order that was never a sale, or a sale cancelled before
    it went out) */
const lineFree = (r: LineRow) => {
  const w = deliveryWaived(r.o);
  return w && r.at.free ? w : null;
};

/* no "Total" line: the file lists cancelled, refunded and test orders too, so adding its columns up would not be sales */
const LINES: FileDef<LineRow> = {
  section: 7,
  rows: (x) =>
    x.orders
      .filter((o) => inSpan(o, x.period.span))
      .sort((a, b) => a.created - b.created || a.id - b.id)
      .map((o) => {
        const a = orderAt(o, x.period.span.to);
        return { o, a, m: orderMoney(o), at: lineAt(o, a, x.period.span.to, x.rateBp) };
      }),
  columns: [
    col<LineRow>({ id: "number", ar: "رقم الطلب (رقم الفاتورة)", en: "Order no. (invoice no.)", kind: "text", on: true, value: (r) => `#${r.o.id}` }),
    /* its own time, also when it counts from a later save (C6), then marked "saved late on <the day>" */
    col<LineRow>({
      id: "placedAt",
      ar: "تاريخ ووقت الطلب",
      en: "Date and time placed",
      kind: "datetime",
      on: true,
      value: (r, x) => (r.o.placed === undefined ? r.o.created : `${cellText("datetime", r.o.placed, x)} · ${x.t("حُفظ متأخرًا في", "saved late on")} ${cellText("date", r.o.created, x)}`),
    }),
    col<LineRow>({ id: "deliveredAt", end: true, ar: "تاريخ التوصيل", en: "Date delivered", kind: "date", value: (r) => r.at.delivered }),
    col<LineRow>({ id: "status", end: true, ar: "الحالة في نهاية الفترة", en: "Status at the end of the period", kind: "text", on: true, value: (r, x) => statusName(r.a.status, x.lang) }),
    col<LineRow>({ id: "channel", ar: "القناة", en: "Channel", kind: "text", value: (r, x) => channelText(r.o, x) }),
    col<LineRow>({ id: "customer", ar: "اسم العميل", en: "Customer name", kind: "text", on: true, value: (r) => r.o.customer }),
    col<LineRow>({ id: "city", ar: "المدينة", en: "City", kind: "text", value: (r) => r.o.city ?? "" }),
    col<LineRow>({ id: "products", ar: "المنتجات والكميات", en: "Products and quantities", kind: "text", value: (r, x) => productsText(r.o, x) }),
    col<LineRow>({ id: "gross", ar: "إجمالي المبيعات", en: "Gross sales", kind: "money", sum: true, value: (r) => r.m.gross }),
    col<LineRow>({ id: "discount", ar: "خصم المنتجات", en: "Product discount", kind: "money", sum: true, value: (r) => r.m.discount }),
    col<LineRow>({ id: "discountCode", ar: "كود الخصم", en: "Discount code", kind: "text", value: (r, x) => promotionNames(r.o).map((n) => promotionName(n, x.lang)).join(x.lang === "ar" ? "، " : ", ") }),
    col<LineRow>({ id: "delivery", ar: "رسوم التوصيل", en: "Delivery fee", kind: "money", sum: true, value: (r) => r.m.delivery }),
    col<LineRow>({ id: "way", ar: "طريقة التوصيل والسرعة", en: "Delivery way and speed", kind: "text", value: (r, x) => wayText(r.o, x) }),
    col<LineRow>({ id: "total", ar: "المجموع", en: "Total", kind: "money", on: true, sum: true, value: (r) => r.m.charged }),
    col<LineRow>({ id: "pay", ar: "طريقة الدفع", en: "Way to pay", kind: "text", value: (r, x) => payName(r.o.pay ?? "none", x) }),
    col<LineRow>({ id: "paid", end: true, ar: "مدفوع أم لا في نهاية الفترة", en: "Paid or not at the end of the period", kind: "text", value: (r, x) => paidState(r, x) }),
    col<LineRow>({
      id: "rate",
      end: true,
      ar: "نسبة العمولة",
      en: "Commission rate",
      kind: "text",
      value: (r, x) => {
        if (!owesCommission(r.o) || isTestOrder(r.a)) return "";
        if (r.at.answered) return x.t("حدّدها رد بسطة على الاعتراض", "Set by Bastah's answer to an objection");
        return `${rateText(r.o.commissionBp ?? x.rateBp)}%`;
      },
    }),
    col<LineRow>({ id: "commission", end: true, ar: "العمولة", en: "Commission", kind: "money", sum: true, value: (r) => r.at.commission }),
    col<LineRow>({ id: "cogs", ar: "تكلفة البضاعة", en: "Cost of goods", kind: "money", value: (r, x) => orderCostOfGoods(r.o) ?? x.t("التكلفة غير معروفة", "Cost unknown") }),
    /* from its status history (empty when not kept: an older order, the tour) */
    col<LineRow>({ id: "paidAt", end: true, ar: "تاريخ الدفع", en: "Payment date", kind: "date", step1: true, value: (r) => r.at.paid }),
    col<LineRow>({ id: "cancelledAt", end: true, ar: "تاريخ الإلغاء", en: "Cancel date", kind: "date", step1: true, value: (r) => r.at.cancelled }),
    col<LineRow>({ id: "refundedAt", end: true, ar: "تاريخ الاسترجاع", en: "Refund date", kind: "date", step1: true, value: (r) => r.at.refunded }),
    col<LineRow>({
      id: "vat",
      ar: "ضريبة المبيعات",
      en: "VAT",
      kind: "money",
      step1: true,
      sum: true,
      /* prices include the tax: each line's part of what it was sold for (storeNumbers.ts orderVat) */
      value: (r) => {
        const v = orderVat(r.o);
        return v === null ? null : fromFils(v);
      },
    }),
    /* only on orders that count (not cancelled, not a test order: owner); his own courier's is an estimate, said in the
       cell and in the column's name */
    /* read at the period's end like its status (lineAt: the free delivery it had cost by then): a quarter or a year
       shows its own end's, never a month's (C4) */
    col<LineRow>({
      id: "freeDelivery",
      end: true,
      ar: "توصيل مجاني تحمّلته",
      en: "Free delivery paid for",
      kind: "money",
      step1: true,
      value: (r, x) => {
        const w = lineFree(r);
        return w === null ? null : w.exact ? w.fee : `${money(w.fee)} ${x.t("(تقديري)", "(estimated)")}`;
      },
      more: (rows, x) => (rows.some((r) => lineFree(r)?.exact === false) ? pair(x, ESTIMATED) : ""),
    }),
  ],
};

/* ============================== 4. Customers (one row per customer) ============================== */

export type CustomerRow = { name: string; city: string; orders: number; spent: number; net: number; first: number; last: number; lost: number };

/** One customer of a period as the Customers file and the Reports page count them, with their key (customerKey; a
    closed month keeps it only as a keyed fingerprint, components/closedMonths.ts) so the months of a quarter or a year
    add up per customer: their sales in the period (customerTotals), the newest order's time (`at`: its name and city are
    the ones shown), their first and last purchase up to the period's end, and `lost`: their orders placed in the period
    that were cancelled or refunded at its end (also kept for a customer with no sale in it, so months add up) */
export type PersonRow = CustomerRow & { k: string; at: number; since?: number };

/** The period's customers (orders 0: only lost orders in it) and the sales with no phone or email (`unknown`) */
export function periodPeople(orders: ReportOrder[], span: Span): { people: PersonRow[]; unknown: number } {
  const { people, unknown } = customerTotals(orders, span);
  const out = new Map<string, PersonRow>();
  for (const [k, p] of people) out.set(k, { k, name: p.name, city: p.city, orders: p.orders, spent: fromFils(p.spent), net: fromFils(p.net), first: p.first, last: p.last, lost: 0, at: p.at, ...(p.since !== p.first ? { since: p.since } : {}) });
  for (const o0 of orders) {
    if (!inSpan(o0, span)) continue;
    /* as it stood at the period's end (storeNumbers.ts orderAt): a closed period's file never changes */
    const o = orderAt(o0, span.to);
    if (isSale(o) || isTestOrder(o)) continue;
    const k = customerKey(o);
    if (!k) continue;
    const p = out.get(k) ?? { k, name: o.customer, city: o.city ?? "", orders: 0, spent: 0, net: 0, first: 0, last: 0, lost: 0, at: 0 };
    p.lost += 1;
    out.set(k, p);
  }
  return { people: Array.from(out.values()), unknown };
}

/** The Customers file's rows: the customers who bought in the period, most orders first (then most spent) */
export const customerRowsOf = (people: readonly PersonRow[]): CustomerRow[] =>
  people
    .filter((p) => p.orders > 0)
    .map((p) => ({ name: p.name, city: p.city, orders: p.orders, spent: p.spent, net: p.net, first: p.first, last: p.last, lost: p.lost }))
    .sort((a, b) => b.orders - a.orders || b.spent - a.spent);

function customerRows(x: Ctx): CustomerRow[] {
  /* the period's customers: their orders that became sales in it (storeNumbers.ts customerTotals, as customersReport
     counts them, on the day of the sale); an order with no phone or email belongs to no one. The key is never written
     in the file. */
  return customerRowsOf(periodPeople(x.orders, x.period.span).people);
}

const CUSTOMERS: FileDef<CustomerRow> = {
  section: 2,
  rows: customerRows,
  columns: [
    col<CustomerRow>({ id: "customer", ar: "العميل", en: "Customer", kind: "text", on: true, legacy: true, value: (r) => r.name }),
    col<CustomerRow>({ id: "city", ar: "المدينة", en: "City", kind: "text", legacy: true, value: (r) => r.city }),
    col<CustomerRow>({ id: "orders", ar: "الطلبات", en: "Orders", kind: "count", on: true, legacy: true, value: (r) => r.orders }),
    col<CustomerRow>({ id: "spent", ar: "المشتريات", en: "Spent", kind: "money", on: true, legacy: true, value: (r) => r.spent }),
    /* «متوسط الطلب»: net sales ÷ sold orders, as everywhere (owner) */
    col<CustomerRow>({ id: "average", ar: "متوسط الطلب", en: "Average sold order", kind: "money", value: (r) => averageSoldOrder(r.net, r.orders) }),
    col<CustomerRow>({ id: "first", ar: "تاريخ أول طلب", en: "First order date", kind: "date", value: (r) => r.first }),
    col<CustomerRow>({ id: "last", ar: "تاريخ آخر طلب", en: "Last order date", kind: "date", on: true, value: (r) => r.last }),
    col<CustomerRow>({ id: "lost", end: true, ar: "ملغاة / مسترجعة في نهاية الفترة", en: "Cancelled / refunded at the end of the period", kind: "count", value: (r) => r.lost }),
  ],
};

/* ============================== 5. Payments (one row per way to pay) ============================== */

/* `collect`: of its orders, the ones still to collect (read at the period's end: a quarter's is its own end's) */
export type PayRow = { key: "cash" | "cliq" | "card" | "none"; orders: number; collect: number; received: number; toCollect: number; total: number; test: number; refunded: number };

function payRows(x: Ctx): PayRow[] {
  /* the one function the Reports page's Payments card reads (storeNumbers.ts paymentsReport): received on the day of
     the sale, still to collect on the day placed; refunds on their own day (refundsIn) */
  return shownPayRows(allPayRows(x.orders, x.period.span));
}

/** Every way to pay's row of `span`, all four, in the file's first order (what a closed month keeps, so the months of a
    quarter or a year add up by way to pay) */
export function allPayRows(orders: ReportOrder[], span: Span): PayRow[] {
  const p = paymentsReport(orders, span);
  const back = refundsIn(orders, span).byPay;
  return (["cliq", "cash", "card", "none"] as const).map((k) => ({ key: k, orders: p[k].count, collect: p[k].collect, received: p[k].received, toCollect: p[k].toCollect, total: p[k].sum, test: p[k].test, refunded: back[k] }));
}

/** The rows the Payments file shows: "not recorded" only when it has anything, most orders first */
export const shownPayRows = (rows: readonly PayRow[]): PayRow[] =>
  rows.filter((r) => r.key !== "none" || r.orders !== 0 || r.test !== 0 || r.total !== 0 || r.refunded !== 0).sort((a, b) => b.orders - a.orders);

const PAYMENTS: FileDef<PayRow> = {
  section: 5,
  totals: true,
  rows: payRows,
  columns: [
    col<PayRow>({ id: "method", ar: "طريقة الدفع", en: "Payment method", kind: "text", on: true, legacy: true, value: (r, x) => payName(r.key, x) }),
    col<PayRow>({ id: "orders", end: true, ar: "الطلبات", en: "Orders", kind: "count", on: true, legacy: true, sum: true, value: (r) => r.orders }),
    col<PayRow>({ id: "received", ar: "المستلم (طلبات مدفوعة)", en: "Received (paid orders)", kind: "money", on: true, sum: true, value: (r) => r.received }),
    col<PayRow>({ id: "toCollect", end: true, ar: "ما زال للتحصيل في نهاية الفترة", en: "Still to collect at the end of the period", kind: "money", on: true, sum: true, value: (r) => r.toCollect }),
    col<PayRow>({ id: "total", end: true, ar: "المجموع", en: "Total", kind: "money", legacy: true, sum: true, value: (r) => r.total }),
    col<PayRow>({ id: "test", end: true, ar: "طلبات تجريبية غير محسوبة في نهاية الفترة", en: "Test orders not counted at the end of the period", kind: "count", sum: true, value: (r) => r.test }),
    /* the money given back in the period (storeNumbers.ts refundsIn: an undone one put back on its day) */
    col<PayRow>({ id: "refunded", ar: "المسترجع", en: "Refunded", kind: "money", step1: true, sum: true, value: (r) => r.refunded }),
  ],
};

/* ============================== 6. Inventory (one row per product) ============================== */

/* `p` null: a product sold in the period that he no longer has (deleted), its own row with its units only */
export type StockRow = { p: Product | null; name: string; units: number };

function stockText(p: Product, x: Ctx): string {
  const name = (c: { ar: string; en: string }) => (x.lang === "ar" ? c.ar || c.en : c.en || c.ar);
  if (p.colours?.length)
    return p.colours
      /* a product with no limit sells its colours with no count (reportFacts.ts stockLeaves): never its colours' old numbers */
      .map((c) => (c.sizes ? Object.entries(c.sizes).map(([s, n]) => `${name(c)} ${s}: ${n}`).join(" · ") : `${name(c)}: ${p.unlimited ? x.t("بلا حد", "No limit") : c.quantity ?? 0}`))
      .join(" · ");
  if (p.sizes?.length) return p.sizes.map((s) => `${s.name}: ${s.quantity}`).join(" · ");
  return "";
}

function stockRows(x: Ctx): StockRow[] {
  const live = x.products.filter((p) => !p.deletedAt);
  /* units sold in the period: the one count the Reports page shows (storeNumbers.ts inventoryReport), so the file's
     total is its figure; a product sold that he no longer has gets its own row */
  const sold = inventoryReport(x.products, x.orders, x.period.span).units;
  const units = new Map<number, number>();
  const gone: StockRow[] = [];
  for (const u of sold) {
    if (u.id !== null) units.set(u.id, (units.get(u.id) ?? 0) + u.qty);
    else gone.push({ p: null, name: u.name, units: u.qty });
  }
  return [...live.map((p) => ({ p, name: p.name, units: units.get(p.id) ?? 0 })), ...gone];
}

/* a product's SKU, then its sizes' and colours' own ("S: AB-1 · M: AB-2 · Red: AB-R"): a colour's code (c:<its id>)
   under the colour's name in the file's language, as the stock column names it */
function skuText(p: Product, x: Ctx): string {
  const colourName = (id: string) => {
    const c = p.colours?.find((k) => k.id === id);
    return c ? (x.lang === "ar" ? c.ar || c.en : c.en || c.ar) : id;
  };
  const own = Object.entries(p.skus ?? {}).map(([k, v]) => `${k.startsWith("c:") ? colourName(k.slice(2)) : k.slice(2)}: ${v}`);
  return [p.sku ?? "", ...own].filter(Boolean).join(" · ");
}

/** A product's stock at the end of the file's period, null: no limit (owner, 20 Dec 2026, R35): the server's stock
    history (server/reportData.ts stockAt, fetched whenever a column below needs it: reportFiles.ts STOCK_AT_END), so a
    file of a period that ended never changes and its row never shows two stocks; without it (the tour): as it is now.
    The one figure the In stock, Status, Stock value and Stock at period end columns read. */
const stockAtEnd = (p: Product, x: Ctx): number | null => {
  if (x.stockAtEnd && p.id in x.stockAtEnd) {
    const v = x.stockAtEnd[p.id];
    return v === null ? null : Math.max(0, v);
  }
  return p.unlimited ? null : Math.max(0, p.quantity);
};
/** The Inventory file's columns that read the stock at the end of the period (the file fetches it for them) */
export const STOCK_AT_END_COLUMNS: readonly string[] = ["inStock", "status", "value", "stockAtEnd"];

const stockStatus = (p: Product | null, x: Ctx) => {
  if (!p) return x.t("لم يعد في منتجاتك", "No longer in your products");
  const q = stockAtEnd(p, x);
  return q === null ? x.t("متوفر", "In stock") : q <= 0 ? x.t("نفد", "Sold out") : q <= p.lowAt ? x.t("قارب على النفاد", "Running low") : x.t("متوفر", "In stock");
};

const INVENTORY: FileDef<StockRow> = {
  section: 6,
  totals: true,
  rows: stockRows,
  columns: [
    col<StockRow>({ id: "product", ar: "المنتج", en: "Product", kind: "text", on: true, legacy: true, value: (r) => r.name }),
    col<StockRow>({ id: "category", ar: "التصنيف", en: "Category", kind: "text", value: (r) => (r.p ? r.p.categories?.join("، ") || r.p.category || "" : "") }),
    col<StockRow>({ id: "brand", ar: "العلامة التجارية", en: "Brand", kind: "text", value: (r) => r.p?.brand ?? "" }),
    col<StockRow>({ id: "price", ar: "السعر الأصلي", en: "Regular price", kind: "money", legacy: true, value: (r) => r.p?.price ?? null }),
    col<StockRow>({ id: "sale", ar: "سعر التخفيض", en: "Sale price", kind: "money", legacy: true, value: (r) => r.p?.sale ?? null }),
    col<StockRow>({ id: "cost", ar: "سعر التكلفة", en: "Cost price", kind: "money", value: (r) => r.p?.cost ?? null }),
    col<StockRow>({
      id: "inStock",
      end: true,
      ar: "المتوفر في نهاية الفترة",
      en: "In stock at the end of the period",
      kind: "text",
      on: true,
      legacy: true,
      value: (r, x) => {
        if (!r.p) return null;
        const q = stockAtEnd(r.p, x);
        return q === null ? x.t("بلا حد", "No limit") : q;
      },
    }),
    /* each size's and colour's count is kept as it is now (the history keeps the product's sum) */
    col<StockRow>({ id: "options", ar: "المخزون لكل مقاس / لون (الآن)", en: "Stock per size / colour (now)", kind: "text", value: (r, x) => (r.p ? stockText(r.p, x) : "") }),
    col<StockRow>({ id: "status", end: true, ar: "الحالة في نهاية الفترة", en: "Status at the end of the period", kind: "text", on: true, legacy: true, value: (r, x) => stockStatus(r.p, x) }),
    /* the cost price is not kept in the history: the stock at the period's end at today's cost, and the name says so */
    col<StockRow>({
      id: "value",
      end: true,
      ar: "قيمة المخزون في نهاية الفترة (بتكلفة اليوم)",
      en: "Stock value at the end of the period (at today's cost)",
      kind: "money",
      sum: true,
      value: (r, x) => {
        if (!r.p) return 0;
        const q = stockAtEnd(r.p, x);
        return q === null || r.p.cost === null ? null : fromFils(toFils(r.p.cost) * q);
      },
    }),
    col<StockRow>({ id: "units", ar: "القطع المباعة في الفترة", en: "Units sold in period", kind: "count", on: true, sum: true, value: (r) => r.units }),
    col<StockRow>({ id: "shown", ar: "ظاهر / مخفي", en: "Shown / hidden", kind: "text", value: (r, x) => (!r.p ? "" : r.p.hidden ? x.t("مخفي", "Hidden") : x.t("ظاهر", "Shown")) }),
    /* his product code (and each size's / colour's own), and the stock as it was at the end of the period's last day */
    col<StockRow>({ id: "sku", ar: "رمز المنتج (SKU)", en: "SKU", kind: "text", step1: true, value: (r, x) => (r.p ? skuText(r.p, x) : "") }),
    col<StockRow>({
      id: "stockAtEnd",
      end: true,
      ar: "المخزون في نهاية الفترة",
      en: "Stock at period end",
      kind: "text",
      step1: true,
      value: (r, x) => {
        if (!r.p) return "";
        const v = stockAtEnd(r.p, x);
        return v === null ? x.t("بلا حد", "No limit") : v;
      },
    }),
  ],
};

/* ============================== 7. Abandoned carts (one row per cart) ============================== */

const CARTS: FileDef<ReportCart> = {
  section: 4,
  rows: (x) => (x.cartsNote ? { note: x.cartsNote } : (x.carts ?? "untracked")),
  columns: [
    /* his name only: never the masked phone or email the Abandoned carts page shows (owner, 19 Dec 2026) */
    col<ReportCart>({ id: "customer", ar: "العميل", en: "Customer", kind: "text", on: true, legacy: true, value: (r, x) => r.name || x.t("عميل بلا اسم", "Customer with no name") }),
    col<ReportCart>({
      id: "products",
      ar: "المنتجات",
      en: "Products",
      kind: "text",
      legacy: true,
      value: (r) => r.lines.map((l) => `${l.name}${l.size ? ` (${l.size})` : ""} × ${l.qty}`).join(" · "),
    }),
    col<ReportCart>({ id: "total", ar: "المجموع", en: "Total", kind: "money", on: true, legacy: true, value: (r) => r.total }),
    col<ReportCart>({ id: "left", ar: "تاريخ الترك", en: "Date left", kind: "datetime", on: true, value: (r) => r.updatedAt }),
    col<ReportCart>({
      id: "status",
      ar: "حالة السلة",
      en: "Cart status",
      kind: "text",
      on: true,
      legacy: true,
      value: (r, x) => (r.recovered ? x.t("أصبحت طلبًا", "Became an order") : r.reminders > 0 ? x.t("تم إرسال تذكير", "Reminder sent") : x.t("لم يتم التذكير", "Not reminded")),
    }),
    col<ReportCart>({ id: "reminders", ar: "التذكيرات المرسلة", en: "Reminders sent", kind: "count", value: (r) => r.reminders }),
    col<ReportCart>({ id: "lastReminder", ar: "آخر تذكير", en: "Last reminder", kind: "datetime", value: (r) => r.remindedAt }),
    col<ReportCart>({ id: "order", ar: "الطلب الذي أصبحته", en: "Order it became", kind: "text", value: (r) => (r.order === null ? "" : `#${r.order}`) }),
    col<ReportCart>({ id: "orderAt", ar: "تاريخ الطلب", en: "Order date", kind: "date", value: (r) => (r.order === null ? null : r.recoveredAt) }),
  ],
};

/* ============================== 8. Visitors (one row per day) ============================== */

/* visitors and views: null when a day of the row is older than the server keeps them (VISITOR_DAYS_KEPT); visits: null
   when older than the two years of visits it sends (VISITS_DAYS_KEPT) */
export type VisitRow = { day: string; visitors: number | null; visits: number | null; views: number | null; orders: number };

/** The server sends visitors and page views for the last 30 Jordan days only (server/storeVisits.ts `days`, today
    included) and visits for two years (`history`) */
export const VISITOR_DAYS_KEPT = 30;

/* the first Jordan day whose visitors and page views the server keeps (as the file is made) */
const visitorsKeptFrom = (x: Ctx): string => addDays(jordanDayKey(x.now.getTime()), -(VISITOR_DAYS_KEPT - 1));
/* the first Jordan day whose visits the server sends (two years) */
const visitsKeptFrom = (x: Ctx): string => addDays(jordanDayKey(x.now.getTime()), -(VISITS_DAYS_KEPT - 1));

/* a day older than that: "not kept", never 0 (owner, R19) */
export const NOT_KEPT: readonly [string, string] = ["غير محفوظ", "Not kept"];
export const NOT_KEPT_SOME: readonly [string, string] = ["غير محفوظ لكل الأيام", "Not kept for every day"];
/* a "Total" of visitors or views: a plain sum only when every row is kept, else it says it is not */
const keptTotal = (rows: VisitRow[], x: Ctx, of: (r: VisitRow) => number | null): Raw => {
  const kept = rows.filter((r) => of(r) !== null);
  if (kept.length === rows.length) return kept.reduce((n, r) => n + (of(r) ?? 0), 0);
  return pair(x, kept.length ? NOT_KEPT_SOME : NOT_KEPT);
};

const VISITORS: FileDef<VisitRow> = {
  section: 3,
  totals: true,
  rows: (x) => {
    if (!x.visits) return "untracked";
    const byDay = new Map(x.visits.days.map((d) => [d.day, d]));
    const history = new Map((x.visits.history ?? []).map((d) => [d.day, d.visits]));
    const keptFrom = visitorsKeptFrom(x);
    const visitsFrom = visitsKeptFrom(x);
    const by = rowOrders(x);
    return x.period.days.map(({ day, span }, i) => {
      /* the orders placed on the row's days, as the Orders file counts them (each as it stood at the period's end) */
      const orders = ordersReport(by[i], span, x.period.span.to).all;
      /* the row's own Jordan days only (a month row of a long period: never a day before the period's first or after
         its last), added up; one day older than the server keeps makes the row's visitors and views "not kept" */
      const r: VisitRow = { day, visitors: 0, visits: 0, views: 0, orders };
      const first = jordanDayNumber(span.from);
      const last = Math.max(first, jordanDayNumber(span.to - 1));
      for (let n = first; n <= last; n++) {
        const k = keyOfDayNumber(n);
        const v = byDay.get(k);
        if (k < visitsFrom && !v) r.visits = null;
        else if (r.visits !== null) r.visits += v?.visits ?? history.get(k) ?? 0;
        if (v || k >= keptFrom) {
          if (r.visitors !== null) r.visitors += v?.visitors ?? 0;
          if (r.views !== null) r.views += v?.views ?? 0;
        } else {
          r.visitors = null;
          r.views = null;
        }
      }
      return r;
    });
  },
  /* a line above the table when some of its days' visitors and views are not kept */
  extras: (x) => ({
    top: [
      ...(x.visits && x.period.from < visitorsKeptFrom(x) && !x.visits.days.some((d) => d.day <= x.period.from)
        ? [[x.t("الزوار ومشاهدات الصفحات", "Visitors and page views"), x.t(`محفوظة لآخر ${VISITOR_DAYS_KEPT} يومًا فقط: الأيام الأقدم «غير محفوظ». الزيارات محفوظة لسنتين.`, `Kept for the last ${VISITOR_DAYS_KEPT} days only: older days say "Not kept". Visits are kept for two years.`)] as [string, string]]
        : []),
      ...(x.visits && x.period.from < visitsKeptFrom(x)
        ? [[x.t("الزيارات", "Visits"), x.t(`محفوظة لآخر ${VISITS_DAYS_KEPT} يومًا فقط: الأيام الأقدم «غير محفوظ».`, `Kept for the last ${VISITS_DAYS_KEPT} days only: older days say "Not kept".`)] as [string, string]]
        : []),
    ],
    bottom: [],
    more: [],
  }),
  columns: [
    col<VisitRow>({ id: "day", ar: "اليوم", en: "Day", kind: "day", on: true, legacy: true, value: (r) => r.day }),
    col<VisitRow>({ id: "visitors", ar: "الزوار", en: "Visitors", kind: "count", sum: true, value: (r, x) => r.visitors ?? pair(x, NOT_KEPT), total: (rows, x) => keptTotal(rows, x, (r) => r.visitors) }),
    col<VisitRow>({ id: "visits", ar: "الزيارات", en: "Visits", kind: "count", on: true, legacy: true, sum: true, value: (r, x) => r.visits ?? pair(x, NOT_KEPT), total: (rows, x) => keptTotal(rows, x, (r) => r.visits) }),
    col<VisitRow>({ id: "views", ar: "مشاهدات الصفحات", en: "Page views", kind: "count", legacy: true, sum: true, value: (r, x) => r.views ?? pair(x, NOT_KEPT), total: (rows, x) => keptTotal(rows, x, (r) => r.views) }),
    col<VisitRow>({ id: "orders", end: true, ar: "الطلبات", en: "Orders", kind: "count", on: true, sum: true, value: (r) => r.orders }),
    col<VisitRow>({
      id: "conversion",
      end: true,
      ar: "معدل التحويل",
      en: "Conversion rate",
      kind: "percent",
      on: true,
      value: (r) => (r.visits ? ratePercent(r.orders, r.visits) : null),
      total: (rows) => {
        /* only when every row's visits are kept: a part would read as the whole */
        if (rows.some((r) => r.visits === null)) return null;
        const v = rows.reduce((n, r) => n + (r.visits ?? 0), 0);
        return v ? ratePercent(rows.reduce((n, r) => n + r.orders, 0), v) : null;
      },
    }),
  ],
};

/* ============================== 9. Bastah commission statement (one row per delivered store order) ============================== */

/* a payment entry: as recorded, or one of the two entries of a correction (the old amount reversed, the new one entered) */
const ENTRY_NAMES: Record<PaymentEntryKind, readonly [string, string]> = {
  paid: ["دفعة", "Payment"],
  reversed: ["تصحيح: عكس المبلغ السابق", "Correction: earlier amount reversed"],
  corrected: ["تصحيح: المبلغ الصحيح", "Correction: amount now"],
};

const STATEMENT: FileDef<StatementOrder> = {
  section: 8,
  rows: (x) => x.statement?.orders ?? "untracked",
  columns: [
    col<StatementOrder>({ id: "number", ar: "رقم الطلب", en: "Order no.", kind: "text", on: true, value: (r) => `#${r.n}` }),
    col<StatementOrder>({ id: "placedAt", ar: "تاريخ الطلب", en: "Date placed", kind: "date", value: (r) => r.placed }),
    col<StatementOrder>({ id: "deliveredAt", ar: "تاريخ التوصيل", en: "Date delivered", kind: "date", on: true, value: (r) => r.delivered }),
    col<StatementOrder>({ id: "base", ar: "أساس العمولة", en: "Base", kind: "money", value: (r) => r.base }),
    col<StatementOrder>({ id: "rate", ar: "النسبة", en: "Rate", kind: "text", value: (r, x) => (r.bp === null ? x.t("حدّدها رد بسطة", "Set by Bastah's answer") : `${rateText(r.bp)}%`) }),
    col<StatementOrder>({ id: "commission", ar: "العمولة", en: "Commission", kind: "money", on: true, value: (r) => r.fee }),
    col<StatementOrder>({ id: "dueAt", ar: "تاريخ الاستحقاق", en: "Due date", kind: "datetime", value: (r) => r.dueAt }),
    col<StatementOrder>({ id: "state", ar: "الحالة", en: "State", kind: "text", on: true, value: (r, x) => pair(x, STATE_NAMES[r.state]) }),
    col<StatementOrder>({ id: "covered", ar: "المدفوع منها", en: "Paid on it", kind: "money", value: (r) => r.covered }),
    col<StatementOrder>({ id: "left", ar: "المتبقي", en: "Left to pay", kind: "money", on: true, value: (r) => r.left }),
    col<StatementOrder>({ id: "objection", ar: "رقم الاعتراض", en: "Objection no.", kind: "text", value: (r) => (r.objection ? `#${r.objection.n}` : "") }),
    col<StatementOrder>({ id: "reason", ar: "سبب الاعتراض", en: "Objection reason", kind: "text", value: (r, x) => (r.objection ? pair(x, REASON_NAMES[r.objection.reason]) : "") }),
    col<StatementOrder>({ id: "answer", ar: "رد بسطة", en: "Bastah's answer", kind: "text", value: (r, x) => (r.objection ? pair(x, DECISION_NAMES[r.objection.decision ?? "open"]) : "") }),
    col<StatementOrder>({ id: "corrected", ar: "المبلغ المصحّح", en: "Corrected amount", kind: "money", value: (r) => r.objection?.corrected ?? null }),
  ],
  extras: (x) => {
    const s = x.statement;
    if (!s) return { top: [], bottom: [], more: [] };
    const m = (n: number) => money(n);
    const cur = x.t("د.أ", "JOD");
    /* the currency in the line's name and a bare number in its cell, so a spreadsheet reads -5.00 as a number (a cell
       "-5.00 JOD" is text starting like a formula, written with a ' first) */
    const line = (ar: string, en: string, n: number): [string, string] => [`${x.t(ar, en)} (${cur})`, m(n)];
    return {
      top: [
        line("الرصيد في بداية الفترة", "Opening balance", s.opening),
        /* every figure as it stood then, never as it is today */
        [x.t("الأرقام كما كانت في", "Figures as they stood on"), cellText("datetime", s.asOf, x)],
      ],
      bottom: [
        line("الرصيد في بداية الفترة", "Opening balance", s.opening),
        /* no + or − in front: a cell starting with + is a formula to a spreadsheet (and would be written with a ' first) */
        line("عمولة الطلبات التي بدأت عمولتها في الفترة: وُصّلت ودُفعت (تُضاف)", "Commission on orders delivered and paid in the period (added)", s.commission),
        /* a refund, cancel or move back in the period of an order whose commission began before (or in) it: its own line,
           so an earlier statement never changes */
        ...(s.back !== 0
          ? [line("عمولة أُعيدت: طلبات أُرجعت أو أُلغيت أو لم تعد موصلة في الفترة (تُطرح)", "Commission back: orders refunded, cancelled or moved back in the period (taken off)", s.back)]
          : []),
        /* only when Bastah answered, in the period, an objection on an order delivered before it */
        ...(s.adjusted !== 0
          ? [line("ردود بسطة على اعتراضات لطلبات سابقة (تُضاف، والسالب يُطرح)", "Bastah's answers to objections on earlier orders (added; below 0 taken off)", s.adjusted)]
          : []),
        /* by the day Bastah recorded each payment (and any correction of one), never an earlier paid-on day (R15) */
        line("المدفوع لبسطة المسجَّل في الفترة (يُطرح)", "Paid to Bastah, recorded in the period (taken off)", s.paid),
        line("الرصيد في نهاية الفترة", "Closing balance", s.closing),
      ],
      more: [
        {
          title: x.t("المدفوع لبسطة (المؤكَّد فقط)", "Payments to Bastah (confirmed only)"),
          /* each payment on the day Bastah recorded it (it counts in the period of that day, so a closed statement never
             changes), the day the merchant says he paid beside it, and a correction as its two entries (R15) */
          rows: [
            [
              x.t("تاريخ التسجيل", "Recorded on"),
              x.t("تاريخ الدفع (كما كُتب)", "Paid on (as written)"),
              x.t("القيد", "Entry"),
              `${x.t("المبلغ", "Amount")} (${cur})`,
              x.t("طريقة الدفع", "Way"),
              x.t("المرجع", "Reference"),
            ],
            ...(s.payments.length
              ? s.payments.map((p: StatementPayment) => [dayText(p.day, x.lang), dayText(p.paidOn ?? p.day, x.lang), pair(x, ENTRY_NAMES[p.entry ?? "paid"]), m(p.amount), payName(p.method, x), p.reference])
              : [[x.t("لا مدفوعات في هذه الفترة", "No payments in this period"), "", "", "", "", ""]]),
          ],
        },
      ],
    };
  },
};

/* ============================== the registry ============================== */

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Every file type, by its saved section number (0-6 kept from before the picker, 7 and 8 new) */
export const FILES: Record<number, FileDef<any>> = { 0: SALES, 1: ORDERS, 2: CUSTOMERS, 3: VISITORS, 4: CARTS, 5: PAYMENTS, 6: INVENTORY, 7: LINES, 8: STATEMENT };
/* eslint-enable @typescript-eslint/no-explicit-any */
export const REPORT_TYPES = 9;
/** The order the types are offered in (the owner's list): Sales, Orders, Order lines, Customers, Payments, Inventory,
    Abandoned carts, Visitors, Bastah commission statement */
export const TYPE_ORDER = [0, 1, 7, 2, 5, 6, 4, 3, 8] as const;

/** A column as the picker shows it */
export type ColumnInfo = { id: string; ar: string; en: string; on: boolean };

/** The columns a file type offers now (step-1 ones only once their data is kept) */
export function columnsOf(section: number): ColumnInfo[] {
  return (FILES[section]?.columns ?? []).filter((c) => !c.step1 || STEP1_DATA).map((c) => ({ id: c.id, ar: c.ar, en: c.en, on: !!c.on }));
}

/** The columns of a file type read at the end of its period (Column.end) */
export const endColumns = (section: number): string[] => (FILES[section]?.columns ?? []).filter((c) => c.end).map((c) => c.id);

/** «نظرة سريعة» / Quick look: the type's short ready-made set, the columns a new report of this type starts on */
export const defaultColumns = (section: number): string[] => columnsOf(section).filter((c) => c.on).map((c) => c.id);

/** The columns a report saved before the picker had (it keeps them) */
export const legacyColumns = (section: number): string[] => (FILES[section]?.columns ?? []).filter((c) => c.legacy).map((c) => c.id);

/** A saved report's columns, cleaned: the known ones of its type, once each, in the type's own order (never the order
    they were saved in, so the CSV and the PDF always read the same). None saved (an older report) or none known: the
    columns the file had before the picker (a new type with none: its starting set). */
export function pickedColumns(section: number, saved: readonly string[] | undefined): string[] {
  const all = (FILES[section]?.columns ?? []).map((c) => c.id);
  const want = new Set(saved ?? []);
  const picked = saved ? all.filter((id) => want.has(id)) : [];
  if (picked.length) return picked;
  const legacy = legacyColumns(section);
  return legacy.length ? legacy : defaultColumns(section);
}

/* ============================== cells ============================== */

/** Money as the files write it: the merchant's way ("22.00", "18.50", "14.475", moneyText.ts merchantMoney), without the
    thousands comma. Written from the whole fils (a file has tens of thousands of money cells; formatting each by the
    browser's number formatting made a year's Order lines file take seconds, R20): the same rounding (roundFils) and the
    same text, two decimals unless the fils need three. */
export function money(n: number): string {
  const v = Number.isFinite(n) ? roundFils(n) : 0;
  const fils = Math.round(Math.abs(v) * 1000);
  if (!Number.isSafeInteger(fils)) return merchantMoney(n).replace(/,/g, "");
  const part = fils % 1000;
  const dec = part % 10 !== 0 ? String(part).padStart(3, "0") : String(part / 10).padStart(2, "0");
  return `${v < 0 && fils > 0 ? "-" : ""}${(fils - part) / 1000}.${dec}`;
}

/* one date formatter per language and way of writing, made once and reused for every cell (making one per cell took
   most of a year's Order lines file, R20) */
const FORMATS = {
  day: { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" },
  month: { timeZone: "UTC", month: "long", year: "numeric" },
  date: { timeZone: JORDAN_TZ, day: "numeric", month: "short", year: "numeric" },
  datetime: { timeZone: JORDAN_TZ, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(lang: Lang, kind: keyof typeof FORMATS): Intl.DateTimeFormat {
  const key = `${lang}:${kind}`;
  let f = formatters.get(key);
  if (!f) formatters.set(key, (f = new Intl.DateTimeFormat(dateLocale(lang), FORMATS[kind])));
  return f;
}

/** A Jordan day as the files write it ("19 December 2026") */
export function dayText(day: string, lang: Lang): string {
  const [y, m, d] = day.split("-").map(Number);
  return formatter(lang, "day").format(new Date(Date.UTC(y, m - 1, d)));
}

/** A month as the files write it ("December 2026") */
export function monthText(month: string, lang: Lang): string {
  const [y, m] = month.split("-").map(Number);
  return formatter(lang, "month").format(new Date(Date.UTC(y, m - 1, 15)));
}

function cellText(kind: Kind, v: Raw, x: Ctx): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "string") return kind === "day" ? (v.length === 7 ? monthText(v, x.lang) : dayText(v, x.lang)) : v;
  switch (kind) {
    case "money":
      return money(v);
    case "count":
      return String(Math.round(v));
    case "percent":
      return `${v}%`;
    case "date":
      return formatter(x.lang, "date").format(new Date(v));
    case "datetime":
      return formatter(x.lang, "datetime").format(new Date(v));
    default:
      return String(v);
  }
}

export type Built = {
  /** the column names (money ones with the currency) and the rows, as text */
  rows: string[][];
  /** lines above and below the table, and tables after it (the commission statement) */
  top: [string, string][];
  bottom: [string, string][];
  more: { title: string; rows: string[][] }[];
  untracked: boolean;
};

/** A file with EVERY column of its type, each cell as its column's one function gives it (before it is written as text):
    what a closed month keeps (components/closedMonths.ts), so any columns he ticks later read the cells saved then, and
    what every file is written from (formatFile). Kept as JSON: every cell is text, a number or null. */
export type FrozenFile = {
  section: number;
  lang: Lang;
  /** every column's id, in the type's order, and its name as the file writes it (an estimate's words and the currency) */
  ids: string[];
  head: string[];
  /** the file has one line instead of rows (not tracked for this store, or a note why there are none) */
  note: string | null;
  /** each row's cells, one per column of `ids` */
  cells: Raw[][];
  /** the "Total" line's cells (null in a column with no total), or null when the file has none */
  total: Raw[] | null;
  top: [string, string][];
  bottom: [string, string][];
  more: { title: string; rows: string[][] }[];
};

/** The columns a file type writes now (step-1 ones only once their data is kept) */
const liveColumns = (section: number) => FILES[section].columns.filter((c) => !c.step1 || STEP1_DATA);
/** A column has a cell on the "Total" line */
const totalled = (c: Column<unknown>) => !!(c.sum || c.total || c.whole);

/** A column's "Total" cell as a plain sum of its cells (money in whole fils); null when any cell is not a number (adding
    the rest would read as the whole) */
export function sumCells(kind: Kind, vals: readonly Raw[]): Raw {
  if (vals.some((v) => typeof v !== "number")) return null;
  const n = vals.reduce<number>((s, v) => s + (kind === "money" ? toFils(v as number) : (v as number)), 0);
  return kind === "money" ? n / 1000 : n;
}

/** The context a file's columns are worked out in */
export const fileCtx = (period: Period, input: FileInput): Ctx => ({ ...input, period: reportPeriod(period, input.now), t: (ar, en) => (input.lang === "ar" ? ar : en) });

/** A file with every column, from `input`, for the period. `given`: rows already worked out (a period made of saved
    months, components/closedMonths.ts) instead of the type's own; its Total line is then the sum of the given rows. */
export function buildRaw(section: number, period: Period, input: FileInput, given?: { rows: unknown[] }): FrozenFile {
  const def = FILES[section];
  const x = fileCtx(period, input);
  const cols = liveColumns(section);
  const cur = x.t("د.أ", "JOD");
  const data = given ? given.rows : def.rows(x);
  const list = Array.isArray(data) ? data : [];
  const head = cols.map((c) => `${input.lang === "ar" ? c.ar : c.en}${c.more ? c.more(list, x) : ""}${c.kind === "money" ? ` (${cur})` : ""}`);
  const extras = given ? { top: [], bottom: [], more: [] } : def.extras ? def.extras(x) : { top: [], bottom: [], more: [] };
  const base = { section, lang: input.lang, ids: cols.map((c) => c.id), head, cells: [] as Raw[][], total: null, top: [] as [string, string][], bottom: [] as [string, string][], more: [] as FrozenFile["more"] };
  if (data === "untracked") return { ...base, note: x.t("لا يُتتبّع بعد لهذا المتجر", "Not tracked yet for this store") };
  if (!Array.isArray(data)) return { ...base, note: data.note };
  /* a long period's day files have one row per month, and say so above the table */
  if (x.period.monthly) extras.top = [[x.t("الصفوف", "Rows"), x.t(`صف لكل شهر: الفترة أطول من ${DAY_ROWS_MAX} يوم`, `One row per month: the period is longer than ${DAY_ROWS_MAX} days`)], ...extras.top];
  const cells = data.map((r) => cols.map((c) => c.value(r, x)));
  let total: Raw[] | null = null;
  if (data.length && def.totals) {
    /* the whole period by the same function the rows and the Reports page use (FileDef.total) */
    const whole = !given && def.total ? def.total(x) : null;
    total = cols.map((c, i) => {
      if (whole !== null && totalled(c)) return c.value(whole, x);
      if (c.total) return c.total(data, x);
      if (!c.sum) return null;
      return sumCells(c.kind, cells.map((row) => row[i]));
    });
  }
  return { ...base, note: null, cells, total, ...extras };
}

/** A file's table with the columns `ids`, written from a file with every column (buildRaw, or a closed month's saved
    one): the same text whichever way it was kept, so a closed month's file reads the cells saved when it closed. A
    column the saved file does not have (added later) is empty. */
export function formatFile(f: FrozenFile, ids: readonly string[]): Built {
  const lang = f.lang;
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const x = { lang, t } as Ctx;
  const want = new Set(ids);
  const cols = liveColumns(f.section).filter((c) => want.has(c.id));
  const at = cols.map((c) => f.ids.indexOf(c.id));
  const cur = t("د.أ", "JOD");
  const head = cols.map((c, i) => (at[i] >= 0 ? f.head[at[i]] : `${lang === "ar" ? c.ar : c.en}${c.kind === "money" ? ` (${cur})` : ""}`));
  if (f.note !== null) return { rows: [head, [f.note, ...head.slice(1).map(() => "")]], top: [], bottom: [], more: [], untracked: true };
  const cell = (row: readonly Raw[], i: number) => (at[i] >= 0 ? cellText(cols[i].kind, row[at[i]], x) : "");
  const rows = [head, ...f.cells.map((r) => cols.map((_, i) => cell(r, i)))];
  if (!f.cells.length) rows.push([t("لا بيانات في هذه الفترة", "No data in this period"), ...head.slice(1).map(() => "")]);
  else if (f.total && cols.some(totalled)) {
    const total = f.total;
    const line = cols.map((c, i) => (totalled(c) ? cell(total, i) : ""));
    /* "Total" in the first cell with nothing to add up; when every picked column has a total, in a first column of its own */
    const label = t("المجموع", "Total");
    const first = cols.findIndex((c) => !totalled(c));
    if (first >= 0) line[first] = label;
    else {
      for (const r of rows) r.unshift("");
      line.unshift(label);
    }
    rows.push(line);
  }
  return { rows, top: f.top.map((l) => [...l] as [string, string]), bottom: f.bottom.map((l) => [...l] as [string, string]), more: f.more.map((m) => ({ title: m.title, rows: m.rows.map((r) => [...r]) })), untracked: false };
}

/** A file's table with the columns `ids` (pickedColumns), from `input`, for the saved report's period */
export function buildFile(section: number, ids: readonly string[], period: Period, input: FileInput): Built {
  return formatFile(buildRaw(section, period, input), ids);
}

/* ============================== the tour's statement ============================== */

/** The platform tour's commission statement, from its made-up store orders, worked out as the tour's Wallet does
    (components/Wallet.tsx tourWallet): each delivered order's commission is due within the hours to pay after delivery
    and paid when they end (one payment each, by CliQ); nothing is objected to. As a real store's, as it stood at the end
    of the period (or now, for one running to today). */
export function tourStatement(orders: ReportOrder[], rateBp: number, payHours: number, from: string, to: string, now: number): CommissionStatement {
  const asOf = Math.min(now, jordanMidnight(addDays(to, 1)));
  const all: StatementOrder[] = [];
  const payments: StatementPayment[] = [];
  for (const o of orders) {
    const c = orderCommissionOf(o, rateBp);
    if (!c || c.at >= asOf) continue;
    const dueAt = c.at + payHours * 3_600_000;
    const paid = dueAt <= asOf;
    all.push({
      n: o.id,
      placed: o.created,
      delivered: c.at,
      base: roundFils(o.total - (o.delivery ?? 0)),
      bp: c.bp,
      fee: c.fee,
      dueAt,
      state: paid ? "paid" : "due",
      covered: paid ? c.fee : 0,
      left: paid ? 0 : c.fee,
      objection: null,
    });
    if (paid && c.fee > 0) payments.push({ day: storeToday(new Date(dueAt)), amount: c.fee, method: "cliq", reference: "" });
  }
  return buildStatement(all, payments, from, to, asOf);
}
