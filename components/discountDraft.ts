/* A discount as its form holds it (DiscountForm.tsx) and as it is saved: one made into the other, what is wrong with it
   before it is saved, and the two lines that tell its details in the list and the form's summary */

import { type Lang } from "./content";
import { latin } from "./digits";
import { CATEGORY_LIST_MAX, cleanCoupon, cleanCouponName, COUPON_CODE, discountType, MAX_MONEY, PICKS_MAX, type Coupon, type DiscountType } from "./records";
import { combOf, NEXT_PREFIX_MAX } from "./discounts";
import { discountWords, type DiscountWords } from "./discountsContent";
import { visibleLength } from "./safe";
import { storeToday, storeTime, dateText } from "./jordanTime";
import { jodText, currencyWord } from "./moneyText";
import { countNum } from "./arCount";

/* ---------------- the form's draft ---------------- */

/* The discount as the form edits it: every field as typed (text), the way the mock-up keeps it. `next`: a next-order
   coupon (owner, decision #37: each order gets its own code made from its prefix once it is delivered, server/nextOrderCodes.ts). `base`: the saved discount being edited, as he saw it. */
export type Draft = {
  id: string | null;
  type: DiscountType;
  next: boolean;
  validDays: string;
  method: "code" | "auto";
  code: string;
  title: string;
  vKind: "pct" | "fix";
  value: string;
  applies: "prods" | "cats";
  picks: number[];
  cats: string[];
  buyBy: "qty" | "amt";
  buyQty: string;
  buyAmt: string;
  buyPicks: number[];
  getQty: string;
  getPicks: number[];
  getKind: "free" | "pct" | "each";
  getVal: string;
  perOrder: boolean;
  perOrderN: string;
  cities: "all" | "some";
  cityPicks: string[];
  capOn: boolean;
  cap: string;
  who: "all" | "new" | "back";
  min: "none" | "amt" | "qty";
  minAmt: string;
  minQty: string;
  limOn: boolean;
  lim: string;
  oneEach: boolean;
  comb: { prod: boolean; order: boolean; ship: boolean };
  start: string;
  startT: string;
  endOn: boolean;
  end: string;
  endT: string;
  base: Coupon | null;
};
export type Errors = Partial<Record<string, string>>;

/* a new discount of one kind, as the mock-up starts it (blank()): from today at the time it is now (the mock-up's
   10:00 is its sample day's hour), no end, every customer, no minimum, no limit, combined with nothing */
export function blank(type: DiscountType, next = false): Draft {
  return {
    id: null, type, next, validDays: "30", method: "code", code: next ? "NEXT" : "", title: "", vKind: "pct", value: "", applies: "prods", picks: [], cats: [],
    buyBy: "qty", buyQty: "2", buyAmt: "", buyPicks: [], getQty: "1", getPicks: [], getKind: "free", getVal: "", perOrder: false, perOrderN: "1",
    cities: "all", cityPicks: [], capOn: false, cap: "", who: "all", min: "none", minAmt: "", minQty: "", limOn: false, lim: "", oneEach: false,
    comb: { prod: false, order: false, ship: false }, start: storeToday(), startT: storeTime(), endOn: false, end: "", endT: "23:59", base: null,
  };
}

/* a saved discount as the form edits it (one saved before the Discounts page reads as what it always was). `base`: the
   saved one, when `c` has his changes on it. */
export function toDraft(c: Coupon, base = c): Draft {
  const t = discountType(c);
  const s = (n: number | undefined) => (n ? String(n) : "");
  return {
    ...blank(t, c.type === 3),
    id: c.id,
    validDays: c.type === 3 ? String(c.validDays || 30) : "30",
    method: c.method === "auto" ? "auto" : "code",
    code: c.code,
    title: c.method === "auto" ? c.name : "",
    vKind: c.kind === "fixed" ? "fix" : "pct",
    value: t === "prod" || t === "order" ? s(c.value) : "",
    applies: c.applies === "cats" ? "cats" : "prods",
    picks: c.picks ?? [],
    cats: c.cats ?? [],
    buyBy: c.buyBy === "amt" ? "amt" : "qty",
    buyQty: s(c.buyQty) || "2",
    buyAmt: s(c.buyAmt),
    buyPicks: c.buyPicks ?? [],
    getQty: s(c.getQty) || "1",
    getPicks: c.getPicks ?? [],
    getKind: c.getKind ?? "free",
    getVal: s(c.getVal),
    perOrder: !!c.perOrder,
    perOrderN: s(c.perOrder) || "1",
    cities: c.cities?.length ? "some" : "all",
    cityPicks: c.cities ?? [],
    capOn: !!c.cap,
    cap: s(c.cap),
    /* (a next-order coupon is for nobody but the customer its code is made for, once: components/discounts.ts
       nextCodeTerms; one saved before with these still reads, and saves, without them) */
    who: c.type === 3 ? "all" : c.who ?? "all",
    min: c.minQty ? "qty" : c.minOrder > 0 && t !== "bxgy" ? "amt" : "none",
    minAmt: s(c.minOrder),
    minQty: s(c.minQty),
    limOn: c.limit > 0,
    lim: s(c.limit),
    oneEach: c.type !== 3 && !!c.oneEach,
    comb: { prod: !!combOf(c).prod, order: !!combOf(c).order, ship: !!combOf(c).ship },
    /* a coupon saved with no start began when it was made: shown from today, as the mock-up's form always has a start */
    start: c.start || storeToday(),
    startT: c.startT || (c.start ? "00:00" : storeTime()),
    endOn: !!c.end,
    end: c.end,
    endT: c.endT || "23:59",
    base,
  };
}

export const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

/* a discount's fields that no form edits: its switch, and what the server alone sets */
export const kept = ({ id, used, active, created, from }: Coupon) => ({ id, used, active, created, from });

/* The draft as the discount it makes, as it is kept (records.ts cleanCoupon; null: it can't be). Only the fields its kind
   and choices use are written, so switching a choice back never leaves an old value behind; its note stays. */
export function toCoupon(d: Draft, lang: Lang): Coupon | null {
  const b = d.base;
  const t = d.type;
  const isAuto = d.method === "auto" && !d.next;
  const value = t === "prod" || t === "order" ? num(d.value) : 0;
  const min = t === "bxgy" ? { amt: 0, qty: 0 } : { amt: d.min === "amt" ? num(d.minAmt) : 0, qty: d.min === "qty" ? num(d.minQty) : 0 };
  const code = latin(d.code).trim().toUpperCase();
  const comb = { ...(d.comb.prod ? { prod: true } : {}), ...(d.comb.order ? { order: true } : {}), ...(d.comb.ship ? { ship: true } : {}) };
  return cleanCoupon({
    ...(b ? kept(b) : { id: "new" }),
    /* the old kinds (records.ts CouponType): free delivery is 1, a next-order coupon 3, the rest keep theirs (0 or 2) */
    type: t === "ship" ? 1 : d.next ? 3 : b && b.type !== 1 && b.type !== 3 ? b.type : 0,
    /* a code discount has no name in the mock-up: an older coupon's own name is kept as it was */
    name: isAuto ? d.title.trim() : b && b.method !== "auto" ? b.name : "",
    code: isAuto ? "" : code,
    description: b?.description ?? "",
    kind: t === "ship" ? "shipping" : d.vKind === "fix" ? "fixed" : "percent",
    value: value > 0 ? value : 0,
    minOrder: min.amt > 0 ? min.amt : 0,
    start: d.start,
    end: d.endOn ? d.end : "",
    limit: d.limOn && num(d.lim) >= 1 ? Math.trunc(num(d.lim)) : 0,
    validDays: d.next ? Math.trunc(num(d.validDays)) : 0,
    dtype: t,
    ...(isAuto ? { method: "auto" as const } : {}),
    ...(t === "prod" && d.applies === "cats" ? { applies: "cats" as const, cats: d.cats } : {}),
    ...(t === "prod" && d.applies === "prods" ? { picks: d.picks } : {}),
    ...(t === "bxgy"
      ? {
          ...(d.buyBy === "amt" ? { buyBy: "amt" as const, buyAmt: num(d.buyAmt) } : { buyQty: Math.trunc(num(d.buyQty)) }),
          buyPicks: d.buyPicks,
          getQty: Math.trunc(num(d.getQty)),
          getPicks: d.getPicks,
          ...(d.getKind !== "free" ? { getKind: d.getKind, getVal: num(d.getVal) } : {}),
          ...(d.perOrder ? { perOrder: Math.trunc(num(d.perOrderN)) } : {}),
        }
      : {}),
    ...(t === "ship" && d.cities === "some" ? { cities: d.cityPicks } : {}),
    ...(t === "ship" && d.capOn ? { cap: num(d.cap) } : {}),
    ...(d.who !== "all" && !d.next ? { who: d.who } : {}),
    ...(min.qty > 0 ? { minQty: Math.trunc(min.qty) } : {}),
    ...(d.oneEach && !d.next ? { oneEach: true } : {}),
    ...(Object.keys(comb).length ? { comb } : {}),
    ...(d.startT ? { startT: d.startT } : {}),
    ...(d.endOn && d.endT ? { endT: d.endT } : {}),
    ...(isAuto && !d.title.trim() ? { name: discountWords[lang].types.ship.t } : {}),
  });
}

/* The mock-up's checks (validate()), with its words */
export function validate(d: Draft, list: Coupon[], w: DiscountWords): Errors {
  const e: Errors = {};
  /* an amount past what is kept (records.ts money) would be saved as none */
  const amount = (v: string, low: string) => (!(num(v) > 0) ? low : num(v) > MAX_MONEY ? w.errTooBig : undefined);
  const need = (k: string, why?: string) => {
    if (why) e[k] = why;
  };
  if (d.method === "code" || d.next) {
    const c = latin(d.code).trim().toUpperCase();
    if (!COUPON_CODE.test(c)) e.code = w.errCode;
    else if (list.some((x) => x.id !== d.id && x.method !== "auto" && x.code.toUpperCase() === c)) e.code = w.errDup;
    /* a next-order coupon's prefix leaves room for the 6 letters/digits added to each code (server/nextOrderCodes.ts) */
    else if (d.next && c.length > NEXT_PREFIX_MAX) e.code = w.errPrefix;
  } else if (visibleLength(cleanCouponName(d.title)) < 2) e.title = w.errTitle;
  if (d.next && !(num(d.validDays) >= 1 && num(d.validDays) <= 365)) e.validDays = w.errDays;
  if (d.type === "prod" || d.type === "order") {
    if (d.vKind === "pct" && num(d.value) > 100) e.value = w.errPct;
    else need("value", amount(d.value, w.errValue));
  }
  if (d.type === "prod") {
    if (d.applies === "prods" && !d.picks.length) e.picks = w.errPicks;
    if (d.applies === "cats" && !d.cats.length) e.cats = w.errCats;
    /* more than is kept (records.ts cleanCoupon) is said, never cut */
    if (d.applies === "prods" && d.picks.length > PICKS_MAX) e.picks = w.errPicksMax;
    if (d.applies === "cats" && d.cats.length > CATEGORY_LIST_MAX) e.cats = w.errCatsMax;
  }
  if (d.type === "bxgy") {
    if (d.buyBy === "qty" && !(num(d.buyQty) >= 1)) e.buyQty = w.errQty;
    if (d.buyBy === "amt") need("buyAmt", amount(d.buyAmt, w.errAmount));
    if (!d.buyPicks.length) e.buyPicks = w.errBuyPicks;
    else if (d.buyPicks.length > PICKS_MAX) e.buyPicks = w.errPicksMax;
    if (!(num(d.getQty) >= 1)) e.getQty = w.errQty;
    if (!d.getPicks.length) e.getPicks = w.errGetPicks;
    else if (d.getPicks.length > PICKS_MAX) e.getPicks = w.errPicksMax;
    if (d.getKind === "pct" && !(num(d.getVal) > 0 && num(d.getVal) <= 100)) e.getVal = w.errPct;
    if (d.getKind === "each") need("getVal", amount(d.getVal, w.errAmount));
    if (d.perOrder && !(num(d.perOrderN) >= 1)) e.perOrderN = w.errCount;
  }
  if (d.type === "ship") {
    if (d.cities === "some" && !d.cityPicks.length) e.cityPicks = w.errCities;
    if (d.capOn) need("cap", amount(d.cap, w.errAmount));
  }
  if (d.type !== "bxgy" && d.min === "amt") need("minAmt", amount(d.minAmt, w.errAmount));
  if (d.type !== "bxgy" && d.min === "qty" && !(num(d.minQty) >= 1)) e.minQty = w.errQty;
  if (d.limOn && !(num(d.lim) >= 1)) e.lim = w.errCount;
  if (d.endOn && !d.end) e.end = w.errEndPick;
  else if (d.endOn && (d.end < d.start || (d.end === d.start && d.endT <= d.startT))) e.end = w.errEnd;
  return e;
}

/* ---------------- the summary's details («التفاصيل») ---------------- */

const dayText = (iso: string, lang: Lang) => dateText(iso, lang, "dayShort");

/* the lines under «التفاصيل», in the mock-up's order (details()); a list row shows the 2nd and 3rd */
export function details(d: Draft, w: DiscountWords, lang: Lang): string[] {
  const out: string[] = [];
  /* an amount he typed, with its currency («…» until he does) */
  const sum = (v: string) => (v ? jodText(Number(v), lang) : `… ${currencyWord(lang)}`);
  out.push(d.who === "new" ? w.whoNew : d.who === "back" ? w.whoBack : w.whoAll);
  if (d.type === "ship") out.push(d.cities === "all" ? w.forEvery : w.forN(d.cityPicks.length));
  if ((d.type === "prod" || d.type === "order") && num(d.value) > 0) out.push(d.vKind === "pct" ? `${countNum(Number(d.value))}% ${w.off}` : `${jodText(Number(d.value), lang)} ${w.off}`);
  if (d.type === "prod") out.push(d.applies === "cats" ? w.onCats(d.cats.length) : w.onProducts(d.picks.length));
  if (d.type === "bxgy") {
    out.push(w.buysLine(d.buyBy === "qty" ? d.buyQty || "…" : sum(d.buyAmt), d.buyBy === "amt"));
    const n = d.getQty || "…";
    out.push(d.getKind === "free" ? w.getsFree(n) : d.getKind === "pct" ? w.getsPct(n, d.getVal || "…") : w.getsEach(n, sum(d.getVal)));
  }
  if (d.type !== "bxgy") out.push(d.min === "none" ? w.noMin : d.min === "amt" ? w.minLine(sum(d.minAmt)) : w.minItemsLine(d.minQty || "…"));
  out.push(d.limOn ? w.upTo(d.lim || "…") : w.noLimit);
  if (d.oneEach) out.push(w.once);
  out.push(d.comb.prod || d.comb.order || d.comb.ship ? w.combines : w.noCombine);
  out.push(d.start === storeToday() ? w.fromToday : w.starts + dayText(d.start, lang));
  if (d.endOn && d.end) out.push(w.ends + dayText(d.end, lang));
  return out;
}
