"use client";

/* «الخصومات» / Discounts (13 Dec 2026): ONE page in place of Coupons and Free delivery, built from the owner's mock-up
   (Downloads\Dukkan-QA\redesign\wip\discounts.js). A discount is a code the customer types at checkout (what a coupon
   was) or automatic (applied by itself, with the name customers see). Four kinds: amount off products, buy X get Y,
   amount off the order, free delivery.

   - The list (or, with none yet, one icon, one sentence and «إنشاء خصم»): status tabs, and per row its name or code,
     two lines of its details, its type, status, uses and an on/off switch. A row opens the discount.
   - «إنشاء خصم» opens the type window; a type opens the full-page form, with a summary beside it that follows every
     edit and holds Save and Cancel. Delete is at the bottom of an existing discount's form.
   - Saved in this browser under "seen-coupons" (records.ts Coupon, with the Discounts fields), like every list of the
     store, and sent to the server (serverSync). The cart and the server apply them (components/discounts.ts).
   - The free delivery offer the old Free delivery page saved ("seen-freedelivery" { on, min }) shows here as one
     automatic free delivery discount until he changes it: then it becomes a row of the list and the old offer is marked
     `moved` (freeDeliveryStore.ts), never rewritten otherwise.
   - Bastah's switches (Diwan > Platform settings > Discounts) hide the kinds and options that are off; the server
     refuses them anyway (discounts.ts discountAllowed).

   The shared widgets (the page heading, the gliding pill, the gooey menus, the date picker, the Liquid Glass tick box
   and switch, the toasts) are being built on build-shared-2026-12-13: their places are marked "PARITY: use <Name>". */

import Link from "next/link";
import { usePlan } from "./planClient";
import { askPlanHref, type PlanId } from "./plans";
import { LockIcon, planLockWords } from "./PlanLock";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { SEARCH_OPEN } from "./searchSources";
import { brandName, type Lang } from "./content";
import { DashboardBar } from "./DashboardBar";
import { DatePicker } from "./dash/DatePicker";
import { pushNotification } from "./notifications";
import { usePrefs } from "./Prefs";
import { latin } from "./digits";
import { searchMatches } from "./foldText";
import { CATEGORY_LIST_MAX, cleanCoupon, cleanCouponName, cleanProduct, COUPON_CODE, couponDates, discountType, MAX_MONEY, parseList, PICKS_MAX, typedCount, typedMoney, type Coupon, type DiscountType, type Product } from "./records";
import { combOf, discountAllowed, LEGACY_FD_ID, legacyCoupon, ALL_FEATURES } from "./discounts";
import { FD_KEY, savedFreeDelivery } from "./freeDeliveryStore";
import { discountWords, type DiscountWords } from "./discountsContent";
import { KNOWN_CITIES, isUnlimited, salePrice, sellableStock } from "./safeOrder";
import { safeStoredImage, visibleLength } from "./safe";
import { useCategoryItems } from "./productFields";
import { categoryKey, categoryLabel, sameCategory } from "./storefront/categories";
import { onCategoryRenames, withRenamedCategories } from "./categoryChanges";
import { dropUndos, offerUndo, snapshot, storageUndo } from "./undo";
import { usePageTitle } from "./pageTitle";
import { leaveFirst, useLeaveGuard } from "./leaveGuard";
import { pullOnlineKeys } from "./serverSync";
import { StatefulButton } from "./StatefulButton";
import { useSendSave } from "./useSendSave";
import { useSaveHold } from "./saveHold";
import { useBoxErrors } from "./useSending";
import { jod, usePublicSettings } from "./platformPublic";
import { EmptyState } from "./dash/EmptyState";
import { StackToast } from "./dash/Toast";
import type { DiscountFeature, DiscountFeatures } from "./diwan/platformSettings";
import { storageEventIs } from "./demoSandbox";
import { InfoNote, marketingNotes } from "./dash/InfoNote";
import { storeToday, storeTime, dateText } from "./jordanTime";
import { jodText, currencyWord, moneyText } from "./moneyText";
import { countNum } from "./arCount";
import { Jod } from "./Jod";
import { COUPON_MAX } from "./records";

const KEY = "seen-coupons";
/* every key a change on this page writes, for its undo (storageUndo) */
const KEYS = [KEY, FD_KEY];

/* The mock-up's colours (redesign/work-in-progress-dashboard-diwan.html :root), in one place so the shared brand
   tokens can replace them in one go. PARITY: use the shared brand colour tokens once build-shared lands. */
const tone = {
  line: "border-dk-line",
  /* the mock-up's soft panel is drawn on its white page; this page is the app's Neutral page colour, so the panel
     keeps the mock-up's step down from the page (Silver) instead of its colour, or it would vanish */
  soft: "bg-silver",
  /* a line inside that panel, the same step down from it as the mock-up's (the spec's Line) */
  panelLine: "border-divider",
  muted: "text-dk-muted",
  brandInk: "text-dk-brand-ink",
  bad: "text-[#c0362c]",
};
/* a white field on a soft panel, as the mock-up's .field */
const field = `w-full rounded-xl border border-control bg-white px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:shadow-[0_0_0_3px_rgb(var(--primary)/.2)] aria-[invalid=true]:border-[#c0362c]`;
/* the mock-up's pill buttons: black (ink), outlined (ghost), pale red (bad) */
const btn = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-[9px] text-[13px] font-semibold transition duration-200 dk-press";
const btnInk = `${btn} bg-btn-ink text-white hover:bg-btn-ink-hover`;
const btnGhost = `${btn} border ${tone.line} bg-white text-dk-ink hover:bg-dk-soft`;
const btnBad = `${btn} bg-[#fbe6e4] text-[#c0362c] hover:bg-[#f7d3cf]`;
/* the mock-up's spring for the windows */
const spring = "[transition-timing-function:cubic-bezier(.34,1.56,.64,1)]";

/* ---------------- icons ----------------
   Two-tone, with no tile (owner's icon rule): a Dark outline (--icon-line) over one Lavender tint shape (--icon-tint). Keyline icons
   (keyline-icons/stroke, MIT), as the mock-up: products = the tag with a percent, buy X get Y = two tags, the order = the
   orders bag, delivery = the truck (its cab tinted); the page's own = the coupon ticket. */
type IconDef = { tint: string; d: string; dots?: string };
const ICONS: Record<DiscountType | "ticket", IconDef> = {
  prod: {
    tint: "M4.99997 4H14C14.5304 4 15.0391 4.21071 15.4142 4.58579L21.4142 10.5858C22.1953 11.3669 22.1953 12.6331 21.4142 13.4142L15.4142 19.4142C15.0391 19.7893 14.5304 20 14 20H4.99997C3.34311 20 1.99997 18.6569 1.99997 17V7C1.99997 5.34315 3.34311 4 4.99997 4Z",
    d: "M4.99997 4H14C14.5304 4 15.0391 4.21071 15.4142 4.58579L21.4142 10.5858C22.1953 11.3669 22.1953 12.6331 21.4142 13.4142L15.4142 19.4142C15.0391 19.7893 14.5304 20 14 20H4.99997C3.34311 20 1.99997 18.6569 1.99997 17V7C1.99997 5.34315 3.34311 4 4.99997 4ZM12.75 15L6.75 9",
    dots: "M11.25 8.5C11.25 9.3284 11.9216 10 12.75 10C13.5784 10 14.25 9.3284 14.25 8.5C14.25 7.6716 13.5784 7 12.75 7C11.9216 7 11.25 7.6716 11.25 8.5ZM5.25 15.5C5.25 16.3284 5.9216 17 6.75 17C7.5784 17 8.25 16.3284 8.25 15.5C8.25 14.6716 7.5784 14 6.75 14C5.9216 14 5.25 14.6716 5.25 15.5Z",
  },
  bxgy: {
    tint: "M6 9C6 7.3431 7.3431 6 9 6L13.1716 6C13.702 6 14.2107 6.2107 14.5858 6.5858L21.4142 13.4142C22.1952 14.1952 22.1952 15.4616 21.4142 16.2426L16.2426 21.4142C15.4616 22.1952 14.1952 22.1952 13.4142 21.4142L6.5858 14.5858C6.2107 14.2107 6 13.702 6 13.1716Z",
    d: "M6 9C6 7.3431 7.3431 6 9 6L13.1716 6C13.702 6 14.2107 6.2107 14.5858 6.5858L21.4142 13.4142C22.1952 14.1952 22.1952 15.4616 21.4142 16.2426L16.2426 21.4142C15.4616 22.1952 14.1952 22.1952 13.4142 21.4142L6.5858 14.5858C6.2107 14.2107 6 13.702 6 13.1716ZM2 9L2 5C2 3.3431 3.3431 2 5 2L9 2",
    dots: "M12.5 11C12.5 11.8284 11.8284 12.5 11 12.5C10.1716 12.5 9.5 11.8284 9.5 11C9.5 10.1716 10.1716 9.5 11 9.5C11.8284 9.5 12.5 10.1716 12.5 11Z",
  },
  order: {
    tint: "M6.1 4.2C6.66656 3.44458 7.55573 3 8.5 3H15.5C16.4443 3 17.3334 3.44458 17.9 4.2L19.8 6.73333C19.9298 6.90643 20 7.11696 20 7.33333V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V7.33333C4 7.11696 4.07018 6.90643 4.2 6.73333L6.1 4.2Z",
    d: "M4.0572 7H19.9428M15 11C15 12.6569 13.6569 14 12 14C10.3431 14 9 12.6569 9 11M6.1 4.2C6.66656 3.44458 7.55573 3 8.5 3H15.5C16.4443 3 17.3334 3.44458 17.9 4.2L19.8 6.73333C19.9298 6.90643 20 7.11696 20 7.33333V18C20 19.6569 18.6569 21 17 21H7C5.34315 21 4 19.6569 4 18V7.33333C4 7.11696 4.07018 6.90643 4.2 6.73333L6.1 4.2Z",
  },
  ship: {
    tint: "M14 8h3a2 2 0 0 1 1.4.6l3 3A2 2 0 0 1 22 13v4a1 1 0 0 1-1 1h-7Z",
    d: "M14 18L14 7C14 5.34315 12.6569 4 11 4L2 4M2 8L8 8M2 12L5 12M2 16L2 17C2 17.5523 2.44772 18 3 18L4 18M10 18L14 18M20 18L21 18C21.5523 18 22 17.5523 22 17L22 13C22 12.4696 21.7893 11.9609 21.4142 11.5858L18.4142 8.58579C18.0391 8.21071 17.5304 8 17 8L14 8M9 18C9 19.1046 8.1046 20 7 20C5.8954 20 5 19.1046 5 18C5 16.8954 5.8954 16 7 16C8.1046 16 9 16.8954 9 18ZM19 18C19 19.1046 18.1046 20 17 20C15.8954 20 15 19.1046 15 18C15 16.8954 15.8954 16 17 16C18.1046 16 19 16.8954 19 18Z",
  },
  ticket: {
    tint: "M5 4H19C20.65685 4 22 5.34315 22 7V9C20.34315 9 19 10.34315 19 12C19 13.65685 20.34315 15 22 15V17C22 18.65685 20.65685 20 19 20H5C3.34315 20 2 18.65685 2 17V15C3.65685 15 5 13.65685 5 12C5 10.34315 3.65685 9 2 9V7C2 5.34315 3.34315 4 5 4Z",
    d: "M5 4H19C20.65685 4 22 5.34315 22 7V9C20.34315 9 19 10.34315 19 12C19 13.65685 20.34315 15 22 15V17C22 18.65685 20.65685 20 19 20H5C3.34315 20 2 18.65685 2 17V15C3.65685 15 5 13.65685 5 12C5 10.34315 3.65685 9 2 9V7C2 5.34315 3.34315 4 5 4ZM9 15L15 9",
    dots: "M10.5 8.5C10.5 9.3284 9.8284 10 9 10C8.1716 10 7.5 9.3284 7.5 8.5C7.5 7.6716 8.1716 7 9 7C9.8284 7 10.5 7.6716 10.5 8.5ZM16.5 15.5C16.5 16.3284 15.8284 17 15 17C14.1716 17 13.5 16.3284 13.5 15.5C13.5 14.6716 14.1716 14 15 14C15.8284 14 16.5 14.6716 16.5 15.5Z",
  },
};
function Icon({ name, size = 22 }: { name: keyof typeof ICONS; size?: number }) {
  const i = ICONS[name];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={i.tint} fill="var(--icon-tint)" stroke="none" />
      <path d={i.d} />
      {i.dots && <path d={i.dots} fill="var(--icon-line)" stroke="none" />}
    </svg>
  );
}

/* ---------------- the form's draft ---------------- */

/* The discount as the form edits it: every field as typed (text), the way the mock-up keeps it. `next`: a next-order
   coupon (owner, decision #37: each order gets its own code made from its prefix once it is delivered, server/nextOrderCodes.ts). `base`: the saved discount being edited (its uses, when it
   was made and the fields this page doesn't edit are kept). */
type Draft = {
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
type Errors = Partial<Record<string, string>>;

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

/* a saved discount as the form edits it (one saved before the Discounts page reads as what it always was) */
function toDraft(c: Coupon): Draft {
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
    base: c,
  };
}

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

/* The draft as the saved discount (records.ts Coupon). Only the fields its kind and choices use are written, so switching
   a choice back never leaves an old value behind; its uses, its note and when it was made are kept. */
function toCoupon(d: Draft, lang: Lang): Coupon {
  const b = d.base;
  const t = d.type;
  const isAuto = d.method === "auto" && !d.next;
  const value = t === "prod" || t === "order" ? num(d.value) : 0;
  const min = t === "bxgy" ? { amt: 0, qty: 0 } : { amt: d.min === "amt" ? num(d.minAmt) : 0, qty: d.min === "qty" ? num(d.minQty) : 0 };
  const code = latin(d.code).trim().toUpperCase();
  const comb = { ...(d.comb.prod ? { prod: true } : {}), ...(d.comb.order ? { order: true } : {}), ...(d.comb.ship ? { ship: true } : {}) };
  /* the old free delivery offer becomes a discount of its own (with its own id) the first time it is saved here */
  const id = d.id && d.id !== LEGACY_FD_ID ? d.id : `${Date.now()}-${isAuto ? "auto" : code}`;
  return {
    id,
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
    ...(d.next ? { from: b?.from || storeToday() } : {}),
    used: b?.used ?? 0,
    ...(b?.usedOnline ? { usedOnline: b.usedOnline } : {}),
    active: b ? b.active : true,
    /* when it was made: a copy of it the server kept from a save whose answer was lost is known as this same discount
       (listMerge.ts), not kept as a second one */
    ...(b?.created && d.id !== LEGACY_FD_ID ? { created: b.created } : !b || d.id === LEGACY_FD_ID ? { created: Date.now() } : {}),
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
    /* (lang: the old free delivery offer gets the name customers see in the language he set it up in) */
    ...(isAuto && !d.title.trim() ? { name: discountWords[lang].types.ship.t } : {}),
  };
}

/** His list with a discount saved from the form (`c`). `cur`: the list as it is now. The form doesn't show whether the
    discount is on, nor its uses, so those stay as the list has them (switched off in another tab, or counted by an order,
    while the form was open). One no longer in the list (new, or deleted in another tab: his edits bring it back instead
    of being lost, as with products) goes first. */
export function withSaved(cur: Coupon[], c: Coupon): Coupon[] {
  const now = cur.find((x) => x.id === c.id);
  if (!now) return [c, ...cur];
  const { usedOnline: _was, ...rest } = c;
  const kept: Coupon = { ...rest, active: now.active, used: now.used, ...(now.usedOnline ? { usedOnline: now.usedOnline } : {}) };
  return cur.map((x) => (x.id === c.id ? kept : x));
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
    else if (d.next && c.length > 14) e.code = w.errPrefix;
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
function details(d: Draft, w: DiscountWords, lang: Lang): string[] {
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

/* ---------------- the list ---------------- */

type Tab = "all" | "on" | "sch" | "exp" | "off";
/* the mock-up's four states, read the way the checkout reads a discount (records.ts couponDates, Jordan time with its
   hours): off; ended (or used up); not started; running */
function statusOf(c: Coupon): Exclude<Tab, "all"> {
  if (!c.active) return "off";
  const when = couponDates(c);
  if (when === "ended" || (c.limit > 0 && c.used >= c.limit)) return "exp";
  return when === "soon" ? "sch" : "on";
}
const PILL: Record<Exclude<Tab, "all">, string> = {
  on: "bg-dk-good-tint text-dk-good",
  sch: "bg-dk-info-tint text-dk-info",
  exp: "bg-[#fbe6e4] text-[#c0362c]",
  off: "bg-dk-soft text-dk-muted",
};

/* The sample coupons an older version could load (s1 to s4): they are not his, so they are dropped */
const OLD_SAMPLES = new Set(["s1", "s2", "s3", "s4"]);

/* his discounts as saved (checked again when read: storage can hold old, broken or hand-changed ones) */
function loadList(): Coupon[] {
  try {
    return parseList(localStorage.getItem(KEY), cleanCoupon).filter((c) => !OLD_SAMPLES.has(c.id));
  } catch {
    return [];
  }
}
/* the old Free delivery page's offer while it still stands on its own (not moved into the list), as a row */
function loadLegacy(lang: Lang): Coupon | null {
  const fd = savedFreeDelivery();
  if (!fd || fd.moved) return null;
  return { ...legacyCoupon(fd.min, fd.on), name: discountWords[lang].types.ship.t };
}
/* his products as the products window lists them (not the deleted ones) */
function loadProducts(): Product[] {
  try {
    return parseList(localStorage.getItem("seen-products"), cleanProduct).filter((p) => !p.deletedAt);
  } catch {
    return [];
  }
}

/* the name a row and the undo note use: the code, or the automatic discount's name */
const shownName = (c: Coupon) => (c.method === "auto" ? c.name : c.code);

/* ====================================================================
   Page
   ==================================================================== */

export function Discounts() {
  const { lang } = usePrefs();
  const w = discountWords[lang];
  const platform = usePublicSettings();
  const features: DiscountFeatures = { ...ALL_FEATURES, ...(platform.discount_features ?? {}) };

  const [list, setList] = useState<Coupon[]>([]);
  const [legacy, setLegacy] = useState<Coupon | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("all");
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const listNow = useRef<Coupon[]>([]);
  listNow.current = list;

  usePageTitle(`${brandName(lang)} | ${w.eyebrow}`);
  const plan = usePlan();

  const read = () => {
    setList(loadList());
    setLegacy(loadLegacy(lang));
    setProducts(loadProducts());
  };
  useEffect(() => {
    read();
    setReady(true);
    /* orders on the public store counted uses on the server since this browser last looked: bring them in */
    void pullOnlineKeys().then(() => setList(loadList()));
    /* another tab changed them, or the server counted uses from his public store: take that list */
    const onStorage = (e: StorageEvent) => storageEventIs(e, KEY, FD_KEY, "seen-products") && read();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* the old offer's row is named in his language */
  useEffect(() => setLegacy(loadLegacy(lang)), [lang]);
  /* only this page can put its discounts back: its undos go when it closes */
  useEffect(() => () => dropUndos("discounts"), []);

  /* every row, the old free delivery offer last (named here, in the language the page is in now: a reload of the rows
     from another tab's change runs with the language of the page's first drawing) */
  const rows = useMemo(() => [...list, ...(legacy ? [{ ...legacy, name: w.types.ship.t }] : [])], [list, legacy, w]);

  /* The dashboard search links here with ?open=ID: that discount's form opens (an unknown id: just the list). The address
     loses ?open so a reload doesn't open it again. */
  useEffect(() => {
    if (!ready) return;
    const openFromAddress = () => {
      const url = new URL(window.location.href);
      const id = url.searchParams.get("open");
      if (id === null) return;
      const hit = [...listNow.current, ...(loadLegacy(lang) ? [loadLegacy(lang) as Coupon] : [])].find((x) => x.id === id);
      if (hit) leaveFirst(() => setDraft(toDraft(hit)));
      url.searchParams.delete("open");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    };
    openFromAddress();
    window.addEventListener(SEARCH_OPEN, openFromAddress);
    return () => window.removeEventListener(SEARCH_OPEN, openFromAddress);
  }, [ready, lang]);

  /** A change written straight into this browser's storage (the list, and the old offer when it moves), with the undo at
      the bottom (PARITY: use toast — the mock-up's toast says the same words; the undo bar is the app's, OWNER DECIDES 10)
      that puts back both keys unless one changed since. The server gets it like any edit (serverSync). */
  const write = (next: Coupon[], legacyAfter: { on: boolean; min: number; moved?: boolean } | null, label: (l: Lang) => string) => {
    const before = snapshot(KEYS);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      if (legacyAfter) {
        const was = savedFreeDelivery();
        localStorage.setItem(FD_KEY, JSON.stringify({ on: legacyAfter.on, min: legacyAfter.min ?? was?.min ?? 25, ...(legacyAfter.moved ? { moved: true } : {}) }));
      }
    } catch {
      /* storage full or blocked: the save below says it did not reach the server */
    }
    const undo = storageUndo(before, snapshot(KEYS), read);
    read();
    if (undo) offerUndo({ scope: "discounts", label, undo });
  };
  const label = (k: "saved" | "deleted" | "turnedOn" | "turnedOff", name: string) => (l: Lang) => `${discountWords[l][k]}: ${name}`;

  const toggle = (c: Coupon) => {
    const on = !c.active;
    if (c.id === LEGACY_FD_ID) write(listNow.current, { on, min: c.minOrder }, label(on ? "turnedOn" : "turnedOff", c.name));
    else write(listNow.current.map((x) => (x.id === c.id ? { ...x, active: on } : x)), null, label(on ? "turnedOn" : "turnedOff", shownName(c)));
  };
  /* saved from the form: a new one goes first (the newest first, as the mock-up); the old offer moves into the list */
  const save = (c: Coupon, from: Draft) => {
    /* the list as it is saved now: another tab may have changed it a moment ago */
    const cur = loadList();
    if (!from.id && c.method !== "auto" && !cur.some((x) => x.id === c.id)) pushNotification("couponCreated", { code: c.code });
    const moving = from.id === LEGACY_FD_ID;
    const fd = savedFreeDelivery();
    write(withSaved(cur, moving && fd && !fd.moved ? { ...c, active: fd.on } : c), moving && fd ? { on: fd.on, min: fd.min, moved: true } : null, label("saved", shownName(c)));
  };
  const remove = (d: Draft) => {
    const c = d.base;
    if (!c) return;
    const fd = savedFreeDelivery();
    if (c.id === LEGACY_FD_ID) write(listNow.current, { on: false, min: fd?.min ?? c.minOrder, moved: true }, label("deleted", c.name));
    else write(listNow.current.filter((x) => x.id !== c.id), null, label("deleted", shownName(c)));
    setDraft(null);
  };

  const open = (d: Draft) => {
    setDraft(d);
    window.scrollTo({ top: 0 });
  };

  /* the kinds Bastah has on (Diwan > Platform settings > Discounts) */
  const types = (["prod", "bxgy", "order", "ship"] as const).filter((k) => features[k] !== false);

  return (
    <div className="dash min-h-screen bg-page">
      {/* the page is in the side menu (Marketing > Discounts): no tab row, as the mock-up */}
      <DashboardBar active="marketing" subtabs={[]} activeSub={0} />
      <main data-lang-fade className="mx-auto max-w-[1720px] px-5 py-8 md:px-10">
        {draft ? (
          <DiscountForm
            key={draft.id ?? "new"}
            initial={draft}
            list={rows}
            products={products}
            features={features}
            onSave={save}
            onDelete={remove}
            onClose={() => {
              setDraft(null);
              setTab("all");
              window.scrollTo({ top: 0 });
            }}
          />
        ) : (
          <ListView w={w} lang={lang} rows={rows} ready={ready} tab={tab} setTab={setTab} features={features} onCreate={() => setPicking(true)} onOpen={(c) => open(toDraft(c))} onToggle={toggle} />
        )}
      </main>
      {picking && (
        <TypePicker
          w={w}
          types={types}
          next={features.order !== false}
          /* the next-order code in a higher plan: the row says so and asks for it (the server saves it off: app/api/store) */
          nextPlan={plan && !plan.features.nextOrder ? { plan: plan.from.nextOrder } : null}
          onPick={(t, next) => {
            setPicking(false);
            open(blank(t, next));
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

/* ---------------- the heading ---------------- */

/* The eyebrow with the page's icon, the title with its last words in the accent colour, a line under it and a button on
   the other side (the mock-up's head()). PARITY: use PageHead */
function Head({ lang, eyebrow, h1, sub, right }: { lang: Lang; eyebrow: string; h1: [string, string]; sub?: string; right?: React.ReactNode }) {
  return (
    <>
      <span className={`inline-flex items-center gap-2 rounded-full bg-dk-tint px-3.5 py-[7px] text-[12.5px] font-semibold leading-none ${tone.brandInk}`}>
        <Icon name="ticket" size={15} />
        {eyebrow}
      </span>
      <div className="mb-[22px] mt-2.5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-bold leading-[1.2]">
            {h1[0]}
            <span className={`text-primary ${lang === "ar" ? "text-[1.12em] [font-family:var(--font-ruqaa),var(--font-sans)]" : "italic [font-family:var(--font-lp-calli),Georgia,serif]"}`}>{h1[1]}</span>
            <InfoNote title={marketingNotes.discounts.title[lang]} text={marketingNotes.discounts[lang]} />
          </h1>
          {sub && <p className={`mt-1.5 max-w-[620px] ${tone.muted}`}>{sub}</p>}
        </div>
        {right}
      </div>
    </>
  );
}

/* ---------------- the list, or the empty page ---------------- */

function ListView({ w, lang, rows, ready, tab, setTab, features, onCreate, onOpen, onToggle }: { w: DiscountWords; lang: Lang; rows: Coupon[]; ready: boolean; tab: Tab; setTab: (t: Tab) => void; features: DiscountFeatures; onCreate: () => void; onOpen: (c: Coupon) => void; onToggle: (c: Coupon) => void }) {
  const create = (
    <button type="button" onClick={onCreate} className={btnInk}>
      + {w.create}
    </button>
  );
  if (!ready) return <Head lang={lang} eyebrow={w.eyebrow} h1={w.h1} />;
  if (!rows.length)
    return (
      <>
        <Head lang={lang} eyebrow={w.eyebrow} h1={w.h1} />
        {/* one 48 px two-tone ticket, one sentence and the button (owner, 9 Dec: no second heading): the app's one empty
            state is drawn after this one (EmptyState) */}
        <EmptyState icon={<Icon name="ticket" size={48} />} hint={w.emptyText} action={{ label: <>+ {w.create}</>, onClick: onCreate }} />
      </>
    );
  const shown = rows.filter((c) => tab === "all" || statusOf(c) === tab);
  const tabs: Tab[] = ["all", "on", "sch", "exp", "off"];
  /* on phones five columns do not fit (the status was written over the type and the count): the type goes under the name.
     The status column holds the longest status in both languages, «استُخدم بالكامل» */
  const grid = "grid grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(5.75rem,.8fr)_minmax(0,.6fr)_60px] items-center gap-3 max-[600px]:grid-cols-[minmax(0,1fr)_5.75rem_2.25rem_38px] max-[600px]:gap-2";
  const wide = "max-[600px]:hidden";
  return (
    <>
      <Head lang={lang} eyebrow={w.eyebrow} h1={w.h1} sub={w.sub} right={create} />
      <section className={`rounded-[28px] ${tone.soft} px-5 py-[18px] max-[380px]:px-2.5`}>
        <div className="mb-3">
          {/* PARITY: use Pill (the gliding pill under the chosen tab) */}
          <div role="tablist" className={`inline-flex flex-wrap gap-0.5 rounded-full ${tone.soft} p-[3px]`}>
            {tabs.map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-full px-[13px] py-[5px] text-[12.5px] transition-colors duration-200 ${tab === k ? "bg-white text-dk-ink shadow-[0_1px_2px_rgb(var(--dark)/.1)]" : tone.muted}`}>
                {w.tabs[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-[18px] bg-white px-4 py-1">
          <div className={`${grid} py-[13px] text-xs ${tone.muted}`}>
            <span>{w.cols[0]}</span>
            <span className={wide}>{w.cols[1]}</span>
            <span>{w.cols[2]}</span>
            <span>{w.cols[3]}</span>
            <span />
          </div>
          {shown.length ? (
            shown.map((c) => {
              const st = statusOf(c);
              const t = discountType(c);
              /* a next-order coupon is said so: its prefix is not a code customers can enter */
              const kind = c.type === 3 ? w.nextType.t : w.types[t].t;
              const name = shownName(c);
              const blocked = !discountAllowed(c, features);
              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${name} · ${kind}`}
                  onClick={() => onOpen(c)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                    e.preventDefault();
                    onOpen(c);
                  }}
                  className={`${grid} cursor-pointer border-t ${tone.line} py-[13px] transition-colors hover:bg-dk-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40`}
                >
                  <span className="min-w-0">
                    <b className={`block truncate text-sm font-semibold ${c.method === "auto" ? "" : "rtl:text-right"}`} dir={c.method === "auto" ? undefined : "ltr"}>{name}</b>
                    <small className={`hidden text-[11.5px] max-[600px]:block ${tone.muted}`}>{kind} · {c.method === "auto" ? w.autoShort : w.codeShort}{blocked && ` · ${w.pausedByBastah}`}</small>
                    <small className={`block text-[11.5px] ${tone.muted}`}>{details(toDraft(c), w, lang).slice(1, 3).join(" · ")}</small>
                  </span>
                  <span className={`grid grid-cols-[auto_1fr] items-center gap-x-2.5 text-[13px] ${wide}`}>
                    <span className="row-span-2 inline-grid place-items-center">
                      <Icon name={t} size={22} />
                    </span>
                    <span>{kind}</span>
                    <small className={`block text-[11.5px] ${tone.muted}`}>{c.method === "auto" ? w.autoShort : w.codeShort}{blocked && ` · ${w.pausedByBastah}`}</small>
                  </span>
                  <span>
                    <span className={`inline-block whitespace-nowrap rounded-full px-[9px] py-0.5 text-[11px] font-semibold ${PILL[st]}`}>{st === "exp" && c.limit > 0 && c.used >= c.limit && couponDates(c) !== "ended" ? w.usedUp : w.status[st]}</span>
                  </span>
                  <span className="text-[13px] font-semibold">
                    <bdi dir="ltr">
                      {c.used}
                      {c.limit > 0 ? ` / ${c.limit}` : ""}
                    </bdi>
                  </span>
                  <span className="flex justify-end">
                    {/* PARITY: use GlassSwitch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={c.active}
                      aria-label={w.turnOn}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggle(c);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                      className={`relative inline-block h-[22px] w-[38px] shrink-0 rounded-full transition-colors duration-300 ${c.active ? "bg-ink" : "bg-dk-line"}`}
                    >
                      <span className={`absolute start-[3px] top-[3px] h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-transform duration-[350ms] ${spring} ${c.active ? "translate-x-4 rtl:-translate-x-4" : ""}`} />
                    </button>
                  </span>
                </div>
              );
            })
          ) : (
            <div className={`border-t ${tone.line} py-3`}>
              <EmptyState compact live icon={<Icon name="ticket" size={32} />} hint={w.none} />
            </div>
          )}
        </div>
      </section>
    </>
  );
}

/* ---------------- windows ---------------- */

/* A centred window over a dimmed page: the backdrop fades in and the box springs up; Escape and a click outside close
   it (the mock-up's .dz-modal) */
function Modal({ labelledBy, onClose, children, className = "" }: { labelledBy: string; onClose: () => void; children: React.ReactNode; className?: string }) {
  const [on, setOn] = useState(false);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <div className={`dash fixed inset-0 z-[90] grid place-items-center bg-[rgba(14,14,12,.42)] p-5 transition-opacity duration-[250ms] ${on ? "opacity-100" : "opacity-0"}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={labelledBy} className={`w-[min(560px,100%)] rounded-[28px] bg-white py-2.5 text-dk-ink shadow-[0_2px_4px_rgb(var(--dark)/.06),0_40px_80px_-24px_rgb(var(--dark)/.28)] transition-transform duration-[450ms] ${spring} ${on ? "" : "translate-y-2.5 scale-[.98]"} ${className}`}>
        {children}
      </div>
    </div>
  );
}
const CloseX = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label={label} className={`grid h-[38px] w-[38px] place-items-center rounded-full border ${tone.line} bg-white text-sm`}>
    ✕
  </button>
);

/* «اختر نوع الخصم»: each kind Bastah has on, with its icon, title, line and an arrow */
function TypePicker({ w, types, next, nextPlan, onPick, onClose }: { w: DiscountWords; types: DiscountType[]; next: boolean; nextPlan: { plan: PlanId | null } | null; onPick: (t: DiscountType, next?: boolean) => void; onClose: () => void }) {
  const { lang } = usePrefs();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  const row = (key: string, icon: DiscountType, t: string, d: string, pick: () => void, i: number) => (
    <button key={key} ref={i === 0 ? first : undefined} type="button" onClick={pick} className={`flex w-full items-center gap-3.5 border-t ${tone.line} px-[22px] py-4 text-start transition-colors duration-200 hover:bg-dk-soft focus-visible:bg-dk-soft focus-visible:outline-none`}>
      <span className="inline-grid shrink-0 place-items-center">
        <Icon name={icon} size={22} />
      </span>
      <span className="flex-1">
        <b className="block text-[14.5px] font-semibold">{t}</b>
        <small className={`mt-0.5 block text-[12.5px] ${tone.muted}`}>{d}</small>
      </span>
      <span aria-hidden className={`text-[22px] ${tone.muted}`}>{lang === "ar" ? "‹" : "›"}</span>
    </button>
  );
  return (
    <Modal labelledBy="dz-pick-t" onClose={onClose}>
      <header className="flex items-center justify-between px-[22px] pb-2.5 pt-3">
        <h2 id="dz-pick-t" className="text-[17px] font-semibold">{w.pickTitle}</h2>
        <CloseX label={w.close} onClick={onClose} />
      </header>
      {types.map((k, i) => row(k, k, w.types[k].t, w.types[k].d, () => onPick(k), i))}
      {/* next-order coupons: not in the mock-up, kept and built (owner, decision #37) */}
      {next && nextPlan && (
        <Link href={askPlanHref("nextOrder", nextPlan.plan)} className={`flex w-full items-center gap-3.5 border-t ${tone.line} px-[22px] py-4 text-start transition-colors duration-200 hover:bg-dk-soft`}>
          <LockIcon size={22} />
          <span className="flex-1">
            <b className="block text-[14.5px] font-semibold">{w.nextType.t}</b>
            <small className={`mt-0.5 block text-[12.5px] ${tone.muted}`}>{planLockWords[lang].chip(nextPlan.plan)}</small>
          </span>
          <span className="text-[12.5px] font-semibold text-primary">{planLockWords[lang].ask}</span>
        </Link>
      )}
      {next && !nextPlan && row("next", "order", w.nextType.t, w.nextType.d, () => onPick("order", true), types.length)}
      <footer className={`flex justify-end border-t ${tone.line} px-[22px] pb-1.5 pt-3`}>
        <button type="button" onClick={onClose} className={btnGhost}>{w.cancel}</button>
      </footer>
    </Modal>
  );
}

/* «اختر المنتجات»: his products with search; the ticked ones are kept with Done */
function ProductsWindow({ w, products, chosen, onDone, onClose }: { w: DiscountWords; products: Product[]; chosen: number[]; onDone: (ids: number[]) => void; onClose: () => void }) {
  const { lang } = usePrefs();
  const [sel, setSel] = useState<number[]>(chosen);
  const [q, setQ] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => search.current?.focus(), []);
  const hits = products.filter((p) => searchMatches([p.name, p.nameAr, p.nameEn], q));
  return (
    <Modal labelledBy="dz-prod-t" onClose={onClose}>
      <header className="flex items-center justify-between px-[22px] pb-2.5 pt-3">
        <h2 id="dz-prod-t" className="text-[17px] font-semibold">{w.chooseProducts}</h2>
        <CloseX label={w.close} onClick={onClose} />
      </header>
      <div className="px-[22px] pb-3 pt-1">
        <input ref={search} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={w.searchProducts} aria-label={w.searchProducts} className={`${field} [&::-webkit-search-cancel-button]:hidden`} />
      </div>
      <div className={`max-h-[min(52vh,420px)] overflow-auto border-t ${tone.line}`}>
        {hits.map((p) => {
          const stock = isUnlimited(p) ? null : sellableStock(p);
          const sale = salePrice(p.price, p.sale);
          const pic = safeStoredImage(p.images?.[0]);
          const on = sel.includes(p.id);
          return (
            <label key={p.id} className={`flex cursor-pointer items-center gap-3 border-b ${tone.line} px-[22px] py-3 transition-colors duration-200 hover:bg-white ${on ? "bg-brand/[.07]" : ""}`}>
              {/* PARITY: use GlassCheck */}
              <input type="checkbox" checked={on} onChange={() => setSel((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))} className="h-[17px] w-[17px] accent-dk-ink" />
              <span className="grid h-[46px] w-[46px] shrink-0 place-items-center overflow-hidden rounded-xl bg-dk-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {pic && <img src={pic} alt="" className="h-full w-full object-cover" />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="truncate text-sm font-semibold">{p.name}</b>
                <small className={`text-xs ${stock === 0 ? tone.bad : tone.muted}`}>
                  {stock === null ? w.always : stock > 0 ? `${w.inStock}${stock}` : w.soldOut}
                  {p.hidden ? ` · ${w.hidden}` : ""}
                </small>
              </span>
              <span className="whitespace-nowrap text-[13px] font-semibold">
                {sale !== null && <s className={`me-1.5 font-normal ${tone.muted}`}>{moneyText(p.price ?? 0)}</s>}
                <Jod n={sale ?? p.price ?? 0} lang={lang} curAs="span" />
              </span>
            </label>
          );
        })}
        {!hits.length && (
          <div className="px-[22px] py-3">
            <EmptyState compact live icon={<Icon name="prod" size={32} />} hint={w.noMatch} />
          </div>
        )}
      </div>
      <footer className={`flex items-center justify-end gap-2 border-t ${tone.line} px-[22px] pb-1.5 pt-3`}>
        <span className={`me-auto self-center text-[13px] ${tone.muted}`}>{sel.length ? `${w.chosen}${sel.length}` : ""}</span>
        <button type="button" onClick={onClose} className={btnGhost}>{w.cancel}</button>
        <button type="button" onClick={() => onDone(sel)} className={btnInk}>{w.done}</button>
      </footer>
    </Modal>
  );
}

/* ====================================================================
   The form
   ==================================================================== */

/* ---- the form's small parts (the mock-up's radio, check, money, count, chips, browse, panel) ----
   Kept outside the form, reading it through FormCtx, so React keeps the same field between keystrokes (a part made
   inside the form would be a new component on every render, and its field would lose the cursor). */
type BrowseKey = "picks" | "buyPicks" | "getPicks";
type Ctx = { d: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void; err: Errors; w: DiscountWords; products: Product[]; browse: (k: BrowseKey) => void };
const FormCtx = createContext<Ctx | null>(null);
const useForm = () => useContext(FormCtx) as Ctx;
const invOf = (err: Errors, k: string) => (err[k] ? { "aria-invalid": true as const, "aria-describedby": `dz-${k}-e` } : {});

function Err({ k }: { k: string }) {
  const { err } = useForm();
  return err[k] ? <small id={`dz-${k}-e`} data-dz-err tabIndex={-1} className={`mt-[5px] block text-xs ${tone.bad}`}>{err[k]}</small> : null;
}
function L({ children, htmlFor, top = true }: { children: React.ReactNode; htmlFor?: string; top?: boolean }) {
  const cls = `mb-1.5 block text-[12.5px] ${tone.muted} ${top ? "mt-3.5" : ""}`;
  return htmlFor ? <label htmlFor={htmlFor} className={cls}>{children}</label> : <p className={cls}>{children}</p>;
}
const Hint = ({ children }: { children: React.ReactNode }) => <small className={`mt-1.5 block text-xs ${tone.muted}`}>{children}</small>;
function Radio<K extends "buyBy" | "getKind" | "cities" | "min">({ k, v, label, children }: { k: K; v: Draft[K]; label: string; children?: React.ReactNode }) {
  const { d, set } = useForm();
  return (
    <>
      <label className="flex cursor-pointer items-start gap-2.5 py-[7px] text-sm">
        <input type="radio" name={`dz-${k}`} checked={d[k] === v} onChange={() => set(k, v)} className="mt-[3px] accent-dk-ink" />
        <span>{label}</span>
      </label>
      {d[k] === v && children && <div className="ms-[26px] pb-2 pt-0.5">{children}</div>}
    </>
  );
}
/* PARITY: use GlassCheck */
function Check({ on, onChange, label, hint, children }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; children?: React.ReactNode }) {
  return (
    <>
      <label className="flex cursor-pointer items-start gap-2.5 py-[7px] text-sm">
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-[3px] accent-dk-ink" />
        <span>
          {label}
          {hint && <small className={`mt-0.5 block text-xs ${tone.muted}`}>{hint}</small>}
        </span>
      </label>
      {on && children && <div className="ms-[26px] pb-2 pt-0.5">{children}</div>}
    </>
  );
}
/* an amount in JOD, or a percent: the unit box after the number */
function Money({ k, unit, ph = "0.00", max = 9 }: { k: "buyAmt" | "getVal" | "cap" | "minAmt" | "value"; unit?: string; ph?: string; max?: number }) {
  const { d, set, err, w } = useForm();
  const { lang } = usePrefs();
  /* more than 3 decimals typed or pasted: 3 are kept (the fils) and he is told, never cut silently */
  const [cut, setCut] = useState(false);
  return (
    <>
      <div className="flex items-center">
        <input id={`dz-${k}`} dir="ltr" inputMode="decimal" placeholder={ph} value={d[k]} onChange={(e) => {
            setCut((typedMoney(e.target.value, 9).split(".")[1] ?? "").length > 3);
            set(k, typedMoney(e.target.value, 3).slice(0, max));
          }} {...invOf(err, k)} className={`${field} h-[42px] rounded-e-none rtl:!rounded-l-none rtl:!rounded-r-xl rtl:text-right`} />
        <span className={`grid h-[42px] place-items-center rounded-e-xl border border-s-0 border-control bg-white px-3 text-[13px] font-semibold ${tone.muted}`}>{unit ?? currencyWord(lang)}</span>
      </div>
      <Err k={k} />
      {cut && !err[k] && <Hint>{w.filsOnly}</Hint>}
    </>
  );
}
/* a whole number with − and + (never under 1) */
function Count({ k }: { k: "buyQty" | "getQty" | "perOrderN" | "minQty" | "lim" }) {
  const { d, set, err, w } = useForm();
  return (
    <>
      <div dir="ltr" className={`flex max-w-[180px] items-center rounded-xl border border-control bg-white`}>
        <button type="button" aria-label={w.less} onClick={() => set(k, String(Math.max(1, (parseInt(d[k], 10) || 0) - 1)))} className="h-10 w-10 shrink-0 text-[17px]">−</button>
        <input id={`dz-${k}`} inputMode="numeric" value={d[k]} onChange={(e) => set(k, typedCount(e.target.value).slice(0, 4))} {...invOf(err, k)} className="h-10 min-w-0 flex-1 bg-transparent px-1 text-center text-sm outline-none aria-[invalid=true]:text-[#c0362c]" />
        <button type="button" aria-label={w.more} onClick={() => set(k, String((parseInt(d[k], 10) || 0) + 1))} className="h-10 w-10 shrink-0 text-[17px]">+</button>
      </div>
      <Err k={k} />
    </>
  );
}
/* chips that tick on and off (categories, cities). `same`: whether a saved value is this chip's (a category saved with
   its name in the other language is still that category's chip). `keepPicked`: a value picked here always shows, ticked,
   so it can be unticked, even when it is no longer one of `items` (a category deleted or renamed in another tab, or the
   browser's list was cleared), as the product form's category picker does: a pick nobody sees is never saved unseen */
function Chips({ k, items, same = (a, b) => a === b, keepPicked = false }: { k: "cats" | "cityPicks"; items: [string, string][]; same?: (a: string, b: string) => boolean; keepPicked?: boolean }) {
  const { d, set } = useForm();
  const off = keepPicked ? d[k].filter((x, i) => !items.some(([v]) => same(x, v)) && d[k].findIndex((y) => same(y, x)) === i) : [];
  const all: [string, string][] = [...items, ...off.map((x): [string, string] => [x, x])];
  return (
    <>
      <div role="group" id={`dz-${k}`} className="mt-2 flex flex-wrap gap-2">
        {all.map(([v, label]) => {
          const on = d[k].some((x) => same(x, v));
          return (
            <button key={v} type="button" aria-pressed={on} onClick={() => set(k, on ? d[k].filter((x) => !same(x, v)) : [...d[k], v])} className={`rounded-full border bg-white px-3 py-1.5 text-[12.5px] text-dk-ink transition-colors duration-200 ${on ? "border-dk-ink font-semibold shadow-[inset_0_0_0_1px_rgb(var(--dark))]" : tone.line}`}>
              {on ? "✓ " : ""}
              {label}
            </button>
          );
        })}
      </div>
      <Err k={k} />
    </>
  );
}
/* «تصفّح»: the products window; the chosen ones as chips with ✕ */
function Browse({ k }: { k: BrowseKey }) {
  const { d, set, err, w, products, browse } = useForm();
  const chosen = products.filter((p) => d[k].includes(p.id));
  /* chosen before, deleted since: said, so a pick nobody sees is never saved unseen */
  const gone = d[k].filter((id) => !products.some((p) => p.id === id));
  return (
    <>
      <div className="mt-2 flex flex-col items-start gap-2">
        <button type="button" id={`dz-${k}`} onClick={() => browse(k)} {...invOf(err, k)} className={`${btnGhost} aria-[invalid=true]:border-[#c0362c]`}>{w.browse}</button>
        {chosen.length || gone.length ? (
          <div className="flex flex-wrap gap-2">
            {chosen.map((p) => {
              const pic = safeStoredImage(p.images?.[0]);
              return (
                <span key={p.id} className={`inline-flex items-center gap-1.5 rounded-full border ${tone.line} bg-white py-[5px] pe-2 ps-3 text-[12.5px]`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {pic && <img src={pic} alt="" className="h-[22px] w-[22px] rounded-full object-cover" />}
                  {p.name}
                  <button type="button" aria-label={`${w.remove}${p.name}`} onClick={() => set(k, d[k].filter((x) => x !== p.id))} className={`rounded-full px-1 py-0.5 text-[11px] leading-none ${tone.muted} hover:bg-dk-line hover:text-dk-ink`}>✕</button>
                </span>
              );
            })}
            {gone.length > 0 && (
              <span className={`inline-flex items-center gap-1.5 rounded-full border border-dashed ${tone.line} bg-white py-[5px] pe-2 ps-3 text-[12.5px] ${tone.muted}`}>
                {w.gonePicks(gone.length)}
                <button type="button" aria-label={`${w.remove}${w.gonePicks(gone.length)}`} onClick={() => set(k, d[k].filter((x) => !gone.includes(x)))} className={`rounded-full px-1 py-0.5 text-[11px] leading-none ${tone.muted} hover:bg-dk-line hover:text-dk-ink`}>✕</button>
              </span>
            )}
          </div>
        ) : (
          <Hint>{w.noPicks}</Hint>
        )}
      </div>
      <Err k={k} />
    </>
  );
}
const Panel = ({ title, children }: { title?: string; children: React.ReactNode }) => (
  <section className={`rounded-[28px] ${tone.soft} px-[22px] py-5`}>
    {title && <h3 className="mb-2.5 text-base font-semibold">{title}</h3>}
    {children}
  </section>
);
/* PARITY: use Gooey (the mock-up's menus open as the gooey menu) */
function Select<V extends string>({ value, onChange, options, label }: { value: V; onChange: (v: V) => void; options: [V, string][]; label?: string }) {
  return (
    <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value as V)} className={`${field} h-[42px]`}>
      {options.map(([v, t]) => (
        <option key={v} value={v}>{t}</option>
      ))}
    </select>
  );
}

function DiscountForm({ initial, list, products, features, onSave, onDelete, onClose }: { initial: Draft; list: Coupon[]; products: Product[]; features: DiscountFeatures; onSave: (c: Coupon, d: Draft) => void; onDelete: (d: Draft) => void; onClose: () => void }) {
  const { lang } = usePrefs();
  const w = discountWords[lang];
  const ship = usePublicSettings().dukkan_ship;
  const [d, setD] = useState<Draft>(initial);
  /* the discount as opened or last saved: only a change since is asked about on the way out (leaveGuard.ts) */
  const [from, setFrom] = useState<Draft>(initial);
  const key = (x: Draft) => JSON.stringify({ ...x, id: null, base: null });
  /* Save shows the discount reaching the server (StatefulButton.tsx); the form closes once it says it was saved */
  const saving = useSendSave();
  /* nothing changes from Save until it closes: what was typed meanwhile would be lost */
  const held = useSaveHold(saving.state === "loading" || saving.state === "success");
  const leave = useLeaveGuard(key(d) !== key(from) || saving.refused);
  const close = () => leave(onClose);
  /* his categories window renamed or deleted categories (maybe in another tab): the discount open here takes the same
     names, keeping what he typed, so its Save never brings an old one back (categoryChanges.ts). The saved discount it
     was opened from (base) takes them too, as that window already gave them to the saved list. */
  useEffect(() => onCategoryRenames((r) => {
    setD((x) => {
      const n = withRenamedCategories(x, "cats", r);
      const base = x.base && withRenamedCategories(x.base, "cats", r);
      return base === x.base ? n : { ...n, base };
    });
    setFrom((x) => withRenamedCategories(x, "cats", r));
  }), []);
  /* a mistake goes when its box changes, or what its rule compares it with */
  const [err, setErr] = useBoxErrors<Errors>({ ...d, code: [d.code, d.method], value: [d.value, d.vKind], getVal: [d.getVal, d.getKind], end: [d.end, d.endT, d.start, d.startT] });
  const [browsing, setBrowsing] = useState<"picks" | "buyPicks" | "getPicks" | null>(null);
  const [toast, setToast] = useState<{ title: string; sub: string } | null>(null);
  /* an answer that comes once the form is gone closes nothing (set again on mount: React's development mode mounts twice) */
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const inv = (k: string) => invOf(err, k);
  /* a Bastah switch that is off hides its option, unless this discount already uses it (he can then take it out) */
  const shows = (k: DiscountFeature, uses: boolean) => features[k] !== false || uses;

  /* his categories (the Products page's list, and any other a product has), each once, named in his language, read again
     whenever the list changes (another tab, his categories window), so a renamed or deleted one is never offered; a discount
     keeps a category by the name products keep (categoryKey) and finds it by either of its names (sameCategory) */
  const catList = useCategoryItems(products);
  const cats = useMemo(() => catList.map((c): [string, string] => [categoryKey(c), categoryLabel(c, lang)]), [catList, lang]);
  const sameCat = (a: string, b: string) => sameCategory(a, b, catList);

  /* «كوبون خصم N» before a code is typed: N counts up with the store's discounts, newest first in the list */
  const defName = () => {
    const codes = list.filter((x) => x.id !== LEGACY_FD_ID);
    const i = codes.findIndex((x) => x.id === d.id);
    return w.defName + (i >= 0 ? codes.length - i : codes.length + 1);
  };

  const submit = () => {
    if (saving.state === "success" || saving.state === "loading") return;
    const e = validate(d, list, w);
    setErr(e);
    const keys = Object.keys(e);
    if (keys.length) {
      /* the first marked field comes into view with the cursor in it, and the toast says how many need a change */
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLElement>('#dz-form [aria-invalid="true"], #dz-form [data-dz-err]');
        first?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        first?.focus?.({ preventScroll: true });
      });
      setToast({ title: w.checkTitle, sub: w.checkSub(keys.length) });
      return;
    }
    const c = toCoupon(d, lang);
    onSave(c, d);
    /* from now on it edits this discount, so pressing Save again (after "Try again") never makes a second one */
    setD((x) => ({ ...x, id: c.id, base: c }));
    setFrom(d);
    void saving.send().then((ok) => ok && alive.current && saving.afterSaved(onClose));
  };

  const ty = w.types[d.type];
  const showAuto = !d.next && shows("auto", d.method === "auto");
  const cityItems: [string, string][] = KNOWN_CITIES.en.map((c, i) => [c, lang === "ar" ? KNOWN_CITIES.ar[i] : c]);
  const combOn = (["prod", "order", "ship"] as const).filter((k) => d.comb[k]);

  return (
    <FormCtx.Provider value={{ d, set, err, w, products, browse: setBrowsing }}>
      <div className="mb-3 flex items-center gap-2.5">
        <button type="button" onClick={close} aria-label={w.back} className={`grid h-[38px] w-[38px] place-items-center rounded-full border ${tone.line} bg-white`}>
          {lang === "ar" ? "→" : "←"}
        </button>
        <span className={tone.muted}>{w.eyebrow}</span>
      </div>
      <Head lang={lang} eyebrow={w.eyebrow} h1={d.base && d.id !== LEGACY_FD_ID ? w.editH : w.createH} />

      <div ref={held} className="grid items-start gap-[22px] min-[1101px]:grid-cols-[minmax(0,1fr)_320px]">
        <form id="dz-form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex min-w-0 flex-col gap-3.5">
          {/* the kind, then code or automatic */}
          <Panel title={d.next ? w.nextType.t : ty.t}>
            {showAuto && (
              <>
                <L top={false}>{w.method}</L>
                {/* PARITY: use Pill (the gliding pill) */}
                <div role="radiogroup" className={`mb-0.5 inline-flex flex-wrap gap-0.5 rounded-full bg-white/70 p-[3px]`}>
                  {(["code", "auto"] as const).map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={d.method === m} onClick={() => set("method", m)} className={`rounded-full px-[13px] py-[5px] text-[12.5px] transition-colors duration-200 ${d.method === m ? "bg-white text-dk-ink shadow-[0_1px_2px_rgb(var(--dark)/.1)]" : tone.muted}`}>
                      {w.methods[m]}
                    </button>
                  ))}
                </div>
              </>
            )}
            {d.method === "code" || d.next ? (
              <>
                <div className={`mb-1.5 flex items-center justify-between ${showAuto ? "mt-3.5" : ""}`}>
                  <label htmlFor="dz-code" className={`text-[12.5px] ${tone.muted}`}>{d.next ? w.prefix : w.code}</label>
                  <button type="button" onClick={() => set("code", randomCode())} className="text-[12.5px] font-semibold text-dk-brand-ink hover:underline">{w.generate}</button>
                </div>
                <input id="dz-code" dir="ltr" maxLength={COUPON_MAX.code} autoComplete="off" spellCheck={false} placeholder="RAMADAN20" value={d.code} onChange={(e) => set("code", latin(e.target.value).toUpperCase().replace(/\s+/g, ""))} {...inv("code")} className={field} />
                <Err k="code" />
                <Hint>{d.next ? w.nextNote : w.codeHint}</Hint>
                {d.next && (
                  <>
                    <L htmlFor="dz-validDays">{w.validDays}</L>
                    <input id="dz-validDays" dir="ltr" inputMode="numeric" value={d.validDays} onChange={(e) => set("validDays", typedCount(e.target.value).slice(0, 3))} {...inv("validDays")} className={`${field} max-w-[220px]`} />
                    <Err k="validDays" />
                  </>
                )}
              </>
            ) : (
              <>
                <L htmlFor="dz-title">{w.title}</L>
                <input id="dz-title" maxLength={COUPON_MAX.name} value={d.title} onChange={(e) => set("title", e.target.value)} {...inv("title")} className={field} />
                <Err k="title" />
                <Hint>{w.titleHint}</Hint>
              </>
            )}
          </Panel>

          {/* the value: a percent or an amount; amount off products also says what it is for */}
          {(d.type === "prod" || d.type === "order") && (
            <Panel title={w.value}>
              <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2">
                <Select<"pct" | "fix"> label={w.valueType} value={d.vKind} onChange={(v) => setD((x) => ({ ...x, vKind: v, value: "" }))} options={[["pct", w.pct], ["fix", w.fix]]} />
                <div>
                  <Money k="value" unit={d.vKind === "pct" ? "%" : currencyWord(lang)} ph={d.vKind === "pct" ? "10" : "0.00"} max={7} />
                </div>
              </div>
              {d.type === "prod" && (
                <>
                  <L>{w.appliesTo}</L>
                  <Select<"prods" | "cats"> label={w.appliesTo} value={d.applies} onChange={(v) => set("applies", v)} options={[["prods", w.prods], ["cats", w.cats]]} />
                  {d.applies === "cats" ? (cats.length || d.cats.length ? <Chips k="cats" items={cats} same={sameCat} keepPicked /> : <><Hint>{w.noCats}</Hint><Err k="cats" /></>) : <Browse k="picks" />}
                </>
              )}
            </Panel>
          )}

          {/* buy X get Y */}
          {d.type === "bxgy" && (
            <Panel title={w.value}>
              <h4 className="mb-1.5 text-sm font-semibold">{w.buys}</h4>
              <Radio k="buyBy" v="qty" label={w.minItems} />
              <Radio k="buyBy" v="amt" label={w.minAmount} />
              <L>{d.buyBy === "qty" ? w.qty : w.amount}</L>
              <div className="max-w-[220px]">{d.buyBy === "qty" ? <Count k="buyQty" /> : <Money k="buyAmt" />}</div>
              <L>{w.anyFrom}</L>
              <Browse k="buyPicks" />
              <hr className={`mb-3.5 mt-[18px] border-0 border-t ${tone.panelLine}`} />
              <h4 className="mb-1.5 text-sm font-semibold">{w.gets}</h4>
              <Hint>{w.getsHint}</Hint>
              <L>{w.qty}</L>
              <Count k="getQty" />
              <L>{w.anyFrom}</L>
              <Browse k="getPicks" />
              <L>{w.atValue}</L>
              <Radio k="getKind" v="pct" label={w.pct}>
                <div className="max-w-[220px]"><Money k="getVal" unit="%" ph="" max={3} /></div>
              </Radio>
              <Radio k="getKind" v="each" label={w.amountEach}>
                <div className="max-w-[220px]"><Money k="getVal" /></div>
              </Radio>
              <Radio k="getKind" v="free" label={w.free} />
              <hr className={`mb-3.5 mt-[18px] border-0 border-t ${tone.panelLine}`} />
              <Check on={d.perOrder} onChange={(v) => set("perOrder", v)} label={w.perOrder}>
                <Count k="perOrderN" />
              </Check>
            </Panel>
          )}

          {/* free delivery: the cities (Jordan only) and the fee it covers */}
          {d.type === "ship" && (
            <Panel title={w.cities}>
              <Radio k="cities" v="all" label={w.allCities} />
              {shows("cities", d.cities === "some") && (
                <Radio k="cities" v="some" label={w.someCities}>
                  <Chips k="cityPicks" items={cityItems} />
                </Radio>
              )}
              {shows("cap", d.capOn) && (
                <>
                  <L>{w.fees}</L>
                  <Check on={d.capOn} onChange={(v) => set("capOn", v)} label={w.capOn}>
                    <div className="max-w-[220px]"><Money k="cap" /></div>
                  </Check>
                </>
              )}
              {/* OWNER DECIDES (decisions-later.md, Mock-up parity 4): the old Free delivery page's note on Bastah Ship's fee
                  stays until he answers */}
              <p className={`mt-3 rounded-xl border ${tone.line} bg-white px-4 py-3 text-xs leading-relaxed ${tone.muted}`}>{ship.price > 0 ? FD_NOTE[lang].paid(jod(ship.price, lang)) : FD_NOTE[lang].free}</p>
            </Panel>
          )}

          {/* (not for a next-order coupon: each code is made for the customer of one order, who has ordered already) */}
          {!d.next && shows("who", d.who !== "all") && (
            <Panel title={w.who}>
              <Select<"all" | "new" | "back"> label={w.who} value={d.who} onChange={(v) => set("who", v)} options={[["all", w.whoAll], ["new", w.whoNew], ["back", w.whoBack]]} />
            </Panel>
          )}

          {d.type !== "bxgy" && (
            <Panel title={w.min}>
              <Radio k="min" v="none" label={w.minNone} />
              <Radio k="min" v="amt" label={w.minAmt}>
                <div className="max-w-[220px]"><Money k="minAmt" /></div>
                {d.type === "prod" && <Hint>{w.minChosen}</Hint>}
                {/* a fixed amount bigger than the minimum: a warning, never a block (owner, decision #52) */}
                {d.vKind === "fix" && num(d.value) > 0 && num(d.minAmt) > 0 && num(d.value) > num(d.minAmt) && <small role="status" className="mt-1.5 block text-xs text-amber-700">{w.overMin}</small>}
              </Radio>
              {shows("minQty", d.min === "qty") && (
                <Radio k="min" v="qty" label={w.minQty}>
                  <Count k="minQty" />
                </Radio>
              )}
            </Panel>
          )}

          <Panel title={w.limit}>
            <Check on={d.limOn} onChange={(v) => set("limOn", v)} label={w.limOn}>
              <Count k="lim" />
            </Check>
            {/* (not for a next-order coupon: each code is made for one customer and works once, components/discounts.ts nextCodeTerms) */}
            {!d.next && shows("oneEach", d.oneEach) && <Check on={d.oneEach} onChange={(v) => set("oneEach", v)} label={w.oneEach} hint={w.oneEachHint} />}
          </Panel>

          {shows("combine", combOn.length > 0) && (
            <Panel title={w.comb}>
              <p className="mb-2 rounded-xl bg-white px-3.5 py-3 text-[13.5px]">{combOn.length ? `${w.combWith}${combOn.map((k) => w.combNames[k]).join(lang === "ar" ? "، " : ", ")}.` : w.combNone}</p>
              {(["prod", "order", "ship"] as const).map((k) => (
                <Check key={k} on={d.comb[k]} onChange={(v) => set("comb", { ...d.comb, [k]: v })} label={w.combRows[k][0]} hint={w.combRows[k][1]} />
              ))}
            </Panel>
          )}

          {/* the dates use the shared easyui-style date picker (components/dash/DatePicker.tsx) */}
          <Panel title={w.schedule}>
            <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2">
              <div>
                <L htmlFor="dz-start" top={false}>{w.start}</L>
                <DatePicker id="dz-start" min={d.base ? undefined : storeToday()} value={d.start} clearable={false} onChange={(v) => v && set("start", v)} className={field} />
              </div>
              <div>
                <L htmlFor="dz-startT" top={false}>{w.time}</L>
                <input id="dz-startT" type="time" dir="ltr" value={d.startT} onChange={(e) => set("startT", e.target.value)} className={field} />
              </div>
            </div>
            {d.endOn ? (
              <>
                <div className="mt-3 grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2">
                  <div>
                    <L htmlFor="dz-end" top={false}>{w.end}</L>
                    <DatePicker id="dz-end" min={d.start} value={d.end} onChange={(v) => set("end", v)} {...inv("end")} className={field} />
                    <Err k="end" />
                  </div>
                  <div>
                    <L htmlFor="dz-endT" top={false}>{w.time}</L>
                    <input id="dz-endT" type="time" dir="ltr" value={d.endT} onChange={(e) => set("endT", e.target.value)} className={field} />
                  </div>
                </div>
                <button type="button" onClick={() => setD((x) => ({ ...x, endOn: false, end: "" }))} className="mt-3 text-[12.5px] font-semibold text-dk-brand-ink hover:underline">{w.noEnd}</button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setD((x) => ({ ...x, endOn: true }));
                  requestAnimationFrame(() => document.getElementById("dz-end")?.focus());
                }}
                className={`mt-3 rounded-full border ${tone.line} bg-white px-3.5 py-[7px] text-[12.5px] font-semibold text-dk-ink`}
              >
                + {w.setEnd}
              </button>
            )}
          </Panel>

          {d.base && (
            <div className="flex justify-start pb-2.5 pt-1">
              <button type="button" onClick={() => onDelete(d)} className={btnBad}>{w.del}</button>
            </div>
          )}
        </form>

        {/* the summary: the name, the method, the kind and the details, with Save and Cancel (sticky beside the form) */}
        <aside className="min-[1101px]:sticky min-[1101px]:top-[70px]">
          <div className={`rounded-[28px] border ${tone.line} bg-white px-5 pb-[18px] pt-1.5 shadow-[0_1px_2px_rgb(var(--dark)/.06),0_12px_40px_-12px_rgb(var(--dark)/.18)]`}>
            <section className={`border-b ${tone.line} py-3.5`}>
              <b className="block break-all text-[15px] font-semibold">{d.method === "code" || d.next ? d.code ? <span dir="ltr">{d.code}</span> : defName() : d.title || w.noName}</b>
              <small className={`text-xs ${tone.muted}`}>{d.method === "code" || d.next ? w.methods.code : w.methods.auto}</small>
            </section>
            <section className={`border-b ${tone.line} py-3.5`}>
              <h4 className="mb-2 text-[13.5px] font-semibold">{w.type}</h4>
              <p className={`flex items-center gap-1.5 text-[13.5px] ${tone.muted}`}>
                <Icon name={d.type} size={20} />
                {d.next ? w.nextType.t : ty.t}
              </p>
            </section>
            <section className={`border-b ${tone.line} py-3.5`}>
              <h4 className="mb-2 text-[13.5px] font-semibold">{w.details}</h4>
              <ul className="grid list-disc gap-[5px] ps-[18px] text-[13px] marker:text-primary">
                {details(d, w, lang).map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </section>
            <div className="flex flex-col gap-2 pt-4">
              <StatefulButton type="button" onClick={submit} state={saving.state} successText={w.saved} className={btnInk}>{w.save}</StatefulButton>
              <button type="button" onClick={close} className={btnGhost}>{w.cancel}</button>
            </div>
          </div>
        </aside>
      </div>

      {browsing && (
        <ProductsWindow
          w={w}
          products={products}
          chosen={d[browsing]}
          onClose={() => setBrowsing(null)}
          onDone={(ids) => {
            set(browsing, ids);
            setBrowsing(null);
          }}
        />
      )}

      {/* the note in the shared toast stack (components/dash/Toast.tsx) */}
      {toast && <StackToast tone="bad" title={toast.title} sub={toast.sub} />}
    </FormCtx.Provider>
  );
}

/** A random code without look-alike characters (no 0/O, 1/I), 8 long as the mock-up's */
function randomCode(length = 8): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/* OWNER DECIDES (decisions-later.md, Mock-up parity 4): the old Free delivery page's note on Bastah Ship's fee, word for
   word, until he answers */
const FD_NOTE: Record<Lang, { paid: (fee: string) => string; free: string }> = {
  en: {
    paid: (fee) => `If you deliver with Bastah Ship, the delivery fee (${fee}) of each free-delivery order is paid by you: it is deducted from the order amount that is paid out to you. The customer pays nothing for delivery.`,
    free: "Bastah Ship is free right now, so a free-delivery order costs you nothing for delivery either.",
  },
  ar: {
    paid: (fee) => `إذا كنت توصّل عبر شحن بسطة، فإن رسوم التوصيل (${fee}) لكل طلب مشمول بالتوصيل المجاني يتحمّلها المتجر: تُخصم من مبلغ الطلب المستحق لك، ولا يدفع العميل أي رسوم توصيل.`,
    free: "شحن بسطة مجاني حاليًا، لذلك لا يكلّفك الطلب المشمول بالتوصيل المجاني أي رسوم توصيل أيضًا.",
  },
};
