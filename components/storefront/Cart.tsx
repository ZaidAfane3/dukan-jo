"use client";

import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { pageLocal, pageTab } from "../pageStorage";
import { sendChange } from "../sendChange";
import type { Lang } from "../content";
import type { FreeDelivery } from "../freeDeliveryStore";
import { CLIQ_SENT, payWord } from "../orderWords";
import type { NoticeWay } from "../orderNoticeRules";
import { payNote, refreshPublicSettings, shipCityLists, storePayKey, storePays, usePublicSettings } from "../platformPublic";
import { LEVEL_NAMES, SHIP_LEVELS, type LegalPage, type ShipLevel } from "../diwan/platformSettings";
import { CountUp, hourWords, SpeedArt, SpeedChoice } from "../ShipSpeed";
import { jordanMobile } from "../phone";
import { lineName } from "../productWords";
import { checkCheckout, isCity, pickedIn, KNOWN_CITIES, freeCovers, freeKeys, orderPays, ownSpeeds, OWN_SPEED_ID, speedKey, speedName, type OwnSpeed, ORDER_LIMITS, sameDayPast, savedPays, shipSpeeds, storeDelivery, storeFulfils, type Payment, type SpeedOffer, colourName, type CheckoutField, type CheckoutValue, type Fulfil, type PricedLine, lineNow, sizeNow } from "../safeOrder";
import { cleanCoupon, COUPON_CODE, discountType, type Coupon, type CouponRefusal } from "../records";
import { appliedLabel, cartRewards, getsAt, moreForFree, priceDiscounts, runningNextCoupon, sentDiscounts, type DiscountInput } from "../discounts";
import { loadDiscounts } from "../freeDeliveryStore";
import type { PlacedPreview } from "../store/previewOrder";
import type { CartPart, CartStyle, ThemeFx } from "./config";
import { canPick, CartNote, LinePicks, RewardSteps } from "./cartParts";
import { basketMost, freeWord, icons, mostWords, priceOf, ProductImage } from "./parts";
import { categoriesOf, type StoreProduct } from "./useStoreData";
import { anyCategoryOf, type CategoryItem } from "./categories";
import { lineStock } from "./basketKeys";
import { attemptRefused, DETAILS, keepAttempt, keepNow, keptAttempt, onForgotten, orderAnswered, refusedChoice, type Attempt, type Checkout, type SentKey } from "./checkoutAttempt";
import { cartKey, cartLinkOf, useServerCart } from "./visitorCart";
import { PIC_SIZES } from "../picture";
import { useVisitorRefresh, useVisitorStore } from "./visitorStore";
import { discountNow, heardClock, rightTime, useStoreClock } from "./storeClock";
import { hasPayLogo, PaymentMethodIcon } from "../PaymentMethodIcon";
import { CopyStatus, StillGlyph, useCopyFeedback } from "../copyFeedback";
import { jodText, roundFils } from "../moneyText";
import { words } from "./cartWords";
import { skins } from "./cartLooks";

/* The customer's basket: what is in it, the free delivery progress and a few suggestions, then the checkout (who, where,
   how to pay) in the same place, and a thank-you. It has four looks a design picks (`look`, cartLooks.ts).
   The order is saved with the merchant's orders, so it shows in his dashboard. Prototype: no payment is taken. */

/** Products to suggest: the same category as the ones given first, then featured ones, then the rest. Never ones already chosen. */
export function suggestFor(all: StoreProduct[], base: StoreProduct[], n: number): StoreProduct[] {
  const taken = new Set(base.map((p) => p.id));
  const cats = new Set(base.flatMap(categoriesOf).filter(Boolean));
  /* only what can be bought now: in stock and priced */
  const left = all.filter((p) => !taken.has(p.id) && p.quantity > 0 && p.price !== null);
  const rank = (p: StoreProduct) => (categoriesOf(p).some((c) => cats.has(c)) ? 0 : p.featured ? 1 : 2);
  return [...left].sort((a, b) => rank(a) - rank(b)).slice(0, n);
}

type Line = { p: StoreProduct; qty: number; /* the size chosen (clothing and shoes) */ size?: string; /* the colour chosen (its id) */ colour?: string };
/* a line's own entry: its product, size and colour */
const lineId = (x: { id: number; size?: string; colour?: string | { id: string } }) => `${x.id}|${x.size ?? ""}|${typeof x.colour === "string" ? x.colour : x.colour?.id ?? ""}`;
const ofLine = (l: Line) => lineId({ id: l.p.id, size: l.size, colour: l.colour });
/* the colour of a line, as the product has it */
const colourOfLine = (l: { p: StoreProduct; colour?: string }) => (l.colour ? l.p.colours?.find((c) => c.id === l.colour) : undefined);
/* a line's product as pictured: a colour with its own pictures shows its first one */
export const picturedIn = (p: StoreProduct, colour?: string): StoreProduct => {
  const own = colourOfLine({ p, colour })?.images?.[0];
  return own ? { ...p, image: own, focus: undefined } : p;
};
/** Under a line's name: the colour chosen (its swatch, the merchant's own colour, and its name) and the size; nothing for
    a product with neither. The basket's lines and the "Added to your cart" box (StorefrontTheme.tsx). */
export function LineChoice({ p, size, colour, lang }: { p: StoreProduct; size?: string; colour?: string; lang: Lang }) {
  const c = colourOfLine({ p, colour });
  return (
    <>
      {c && (
        <p className="flex items-center gap-1.5 text-xs font-semibold opacity-80">
          <span aria-hidden className="inline-block h-3 w-3 shrink-0 rounded-full ring-1 ring-inset ring-black/20" style={{ background: c.hex }} />
          {lang === "ar" ? "اللون" : "Colour"}: <bdi>{colourName(c, lang)}</bdi>
        </p>
      )}
      {size && <p className="text-xs font-semibold opacity-70">{lang === "ar" ? "المقاس" : "Size"}: <bdi>{size}</bdi></p>}
    </>
  );
}
/** A line of the basket the store could not keep as it was: it sold out or went (qty 0), or fewer are left (qty: what
    the basket has now). `name` "": a product the store no longer shows at all. */
export type LostLine = { name: string; size?: string; /* the colour's names */ colour?: { ar: string; en: string }; qty: number };
type Pay = "cliq" | "cash" | "card";

/* The merchant's discounts, as this page knows them */
const storeCoupons = (): Coupon[] => loadDiscounts();

/* An automatic discount taken off at checkout because it isn't for this customer, and why */
type Gone = { name: string; why: "new" | "back" | "once" };

/** Why a delivered order doesn't get free delivery ("" too when there is nothing true to say) */
export type FreeMiss = "" | "comb" | "speed";
/** The free delivery offer as the basket stands, for the store's bar and product page (CartPanel onFree): `left` more to
    add (0: it has it; null: no amount can be promised, `miss` says why), and `from` for an empty basket (components/
    discounts.ts moreForFree) */
export type FreeShown = { left: number | null; from: number | null; miss: FreeMiss };
/** Before the cart said it (and in the designer): the offer's own amount. `spent`: the basket after its discounts */
export const freeAsSaved = (fd: FreeDelivery, spent: number): FreeShown => ({ left: fd.on ? roundFils(Math.max(0, fd.min - spent)) : null, from: fd.on ? fd.min : null, miss: "" });
/** The store's bar and product page, said instead of "Your order gets free delivery" when the order reaches the amount
    but the cart charges delivery */
export function freeMissText(miss: Exclude<FreeMiss, "">, lang: Lang): string {
  if (miss === "speed") return lang === "ar" ? "التوصيل المجاني لا يشمل سرعة التوصيل التي اخترتها" : "Free delivery doesn't cover the delivery speed you chose";
  return lang === "ar" ? "التوصيل المجاني لا يجتمع مع الخصم على طلبك" : "Free delivery doesn't combine with your order's discount";
}

/* A discount as the cart and the thank-you name it: its code, or the name customers saw */
type Named = { code: string; name: string };
/* The discounts that took something off the products or the order, each named, as the merchant's order panel and
   invoice name them (records.ts discountOf: free delivery is in the delivery line, so it is left out here) */
function namedOf(list: unknown[]): Named[] {
  return list.flatMap((d): Named[] => {
    if (!d || typeof d !== "object") return [];
    const x = d as Record<string, unknown>;
    if (x.dtype === "ship" || !(typeof x.amount === "number" && x.amount > 0)) return [];
    const code = typeof x.code === "string" ? x.code.slice(0, 24) : "";
    const name = typeof x.name === "string" ? x.name.slice(0, 80) : "";
    return code || name ? [{ code, name }] : [];
  }).slice(0, 10);
}

/* A key for one checkout on the public store (letters, digits and dashes, as the server takes it) */
function checkoutKey(): string {
  try {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
  }
}

/* A customer's details kept for one store in this browser (localStorage), so a reload or another visit finds them
   filled in. Only what a person types for any order: name, mobile, email, city and address. They go when he signs out of
   his account or deletes it (checkoutAttempt.ts forgetCheckouts). */
const detailsStore = (slug: string) => `${DETAILS}${slug.trim().toLowerCase()}`;
const DETAIL_KEYS = ["name", "phone", "email", "city", "address"] as const;
/* the checkout's details before anything is typed or taken back (this very object: nothing to keep yet) */
const NO_DETAILS = { name: "", phone: "", email: "", city: "", address: "", note: "", deliveryNote: "" };
function keptDetails(slug: string): Partial<Record<(typeof DETAIL_KEYS)[number], string>> | null {
  try {
    const v = JSON.parse(pageLocal.getItem(detailsStore(slug)) ?? "null") as Record<string, unknown> | null;
    if (!v || typeof v !== "object") return null;
    const out: Partial<Record<(typeof DETAIL_KEYS)[number], string>> = {};
    for (const k of DETAIL_KEYS) if (typeof v[k] === "string") out[k] = (v[k] as string).slice(0, 300);
    return out;
  } catch {
    return null;
  }
}
function keepDetails(slug: string, form: Record<(typeof DETAIL_KEYS)[number], string>) {
  try {
    const v = Object.fromEntries(DETAIL_KEYS.map((k) => [k, form[k]]));
    if (DETAIL_KEYS.some((k) => form[k].trim())) pageLocal.setItem(detailsStore(slug), JSON.stringify(v));
    else pageLocal.removeItem(detailsStore(slug));
  } catch {
    /* storage turned off: nothing kept */
  }
}

/* the server's answer for an order that is in (POST /api/public/store/<link>/orders) */
type PlacedAnswer = { number: number; items: PricedLine[]; total: number; subtotal?: number; discount?: number; delivery?: number; coupon?: string | null; pay?: unknown; /* every discount it got (server/storeOrders.ts PlacedOrder) */ discounts?: unknown; fulfil?: string; feeOpen?: boolean; speed?: string; speedName?: unknown; /* its next-order code comes on delivery (server/storeOrders.ts PlacedOrder) */ nextLater?: unknown; /* who the order reaches, when it isn't who he typed now (the same) */ contact?: unknown };

/* how long one send of an order may take before it is given up (and sent once more with the same key) */
const SEND_TIMEOUT = 20_000;

/* the order a checkout placed, for its thank-you */
type Placed = { /* a code for his next order comes once it is delivered */ nextLater?: boolean; number: number; items: PricedLine[]; subtotal: number; discount: number; coupon: string | null; /* the discounts that took something off, each named (its code, or the name customers saw) */ named: Named[]; delivery: number; fulfil: Fulfil; feeOpen: boolean; total: number; /* the speed it goes at (none: standard, or nothing to choose), its name and how long it takes; his own courier's option is drawn as express */ speed: ShipLevel | null; speedName: string; speedTime: string; phone: string; email: string; pay: Pay | null; /* something in it is delivered (no delivery line otherwise) */ ships: boolean };
/* the cart had to change at checkout: he sees what changed before ordering. "items": stock or a product's price,
   "delivery": the delivery price (to `fee`), "both", or "total": something else in the total (a coupon's terms)
   (`gone`: the automatic discounts the server found aren't for this customer, each named with why) */
type ChangedNote = false | true | { why: "items" | "delivery" | "both" | "total"; fee?: number; ask?: boolean; gone?: Gone[] };
type Step = "cart" | "details" | "done";
/* one checkout's own view (CartPanel `views`): its step, its stock notes, what changed, why its last press stopped, its thank-you */
type CheckoutView = { step: Step; lost: LostLine[]; changed: ChangedNote; sendErr: string; placed: Placed | null };
const freshView = (step: Step): CheckoutView => ({ step, lost: [], changed: false, sendErr: "", placed: null });

/* The checkout's key in this tab's storage while the order is on its way (one per store), with the order it was made
   for, so a reload in the middle finds both again: the same order sent again after the reload gets the order already
   placed, not a second one. His details, choices and code come back as he left them, never as an older send had them.
   The basket's checkout and «اشترِ الآن» / "Buy it now" each keep their own (`which`): one never answers for the other. */
/* Whether the basket keeps its own discount code after an order from `checkout` (`orderCode`: the code that order used):
   only a «اشترِ الآن» / "Buy it now" order that did not use that same code, as a code an order used may be used up now.
   The one rule for the live store and the merchant's preview. */
function basketKeepsCode(checkout: Checkout, orderCode: string | null | undefined, basketCode: string): boolean {
  const mine = basketCode.trim().toUpperCase();
  return checkout === "quick" && !(orderCode && mine && orderCode.trim().toUpperCase() === mine);
}
/* The code he applied, kept in this tab for the visit (one per store) like the rest of the cart, so a reload doesn't
   forget it. It is only a reminder: on the next page it is checked by the server again (applyRemoteCoupon), as if
   typed, and its minimum against the basket. */
const couponStore = (slug: string) => `bastah-coupon:${slug.trim().toLowerCase()}`;
function keptCoupon(slug: string): string {
  try {
    const v = pageTab.getItem(couponStore(slug)) ?? "";
    return COUPON_CODE.test(v) ? v : "";
  } catch {
    return "";
  }
}
function keepCoupon(slug: string, code: string) {
  try {
    if (code) pageTab.setItem(couponStore(slug), code);
    else pageTab.removeItem(couponStore(slug));
  } catch {
    /* storage turned off: the code holds until the page is left */
  }
}

/** The page shows a made-up store, not the merchant's: a ready theme's own, or Bastah's sample one (app/(merchant)/store/StorePreview.tsx).
    An order placed there stays on the page. */
export const MadeUpStore = createContext(false);

/* `pickup`: the merchant lets customers collect the order, so checkout offers it and then asks no city or address */
/* `orderTo`: the public store (app/[slug]) at this link name. The order is sent to Bastah's server
   (POST /api/public/store/<link>/orders), which prices it again from the store's saved products (the stock is taken once it is confirmed) and
   keeps it for the merchant; coupons are checked by the server too. Nothing of the store is read from the visitor's
   own storage (only his basket is kept there, by the storefront: visitorBasket.ts), and no payment is taken: the
   card option says nothing is charged (no "test order" wording reaches the customer). Without it (the merchant's own preview) the order is saved in his browser, as
   before. */
/* `ownFee`: the merchant delivers with his own courier and charges this per order ("ask": he never set a fee, so the
   checkout says the store confirms it and charges none); null with Bastah Ship (its price from Diwan) */
/* `shipMode`: how he delivers; null: not chosen yet, home delivery is not offered (safeOrder storeDelivery).
   `chosenPays`: the ways to pay he chose (left out: every way Bastah has on; safeOrder orderPays) */
/* `ownOptions`: with his own courier, his own delivery options as saved (safeOrder ownSpeeds) */
/** One of the store's published policies as the checkout links it: its title in the visitor's language, its own address
    (`href`, opened in a new tab so the checkout stays as it is) or, where the store has no addresses of its own (the
    designer's preview), `onOpen` */
export type StorePolicyLink = { key: LegalPage; title: string; href?: string; onOpen?: () => void };
function PolicyLink({ link, newTab }: { link: StorePolicyLink; newTab: string }) {
  const cls = "font-semibold underline underline-offset-2 hover:opacity-80";
  if (link.href)
    return (
      <a href={link.href} target="_blank" rel="noopener" className={cls}>
        <bdi>{link.title}</bdi>
        <span className="sr-only"> ({newTab})</span>
      </a>
    );
  return (
    <button type="button" onClick={link.onOpen} disabled={!link.onOpen} className={`${cls} disabled:no-underline disabled:opacity-100`}>
      <bdi>{link.title}</bdi>
    </button>
  );
}

export function CartPanel({ fx = [], moveLine, sampleOffers, page: pageIn = false, startAt = "cart", turn, holdEscape, open, onClose, lang, lines, products, setQty, fd: fdIn, priceLanguage, onCleared, pickup: pickupSaved = false, ownFee = null, ownCities, shipMode, freeSpeeds, ownOptions, chosenPays, look = "drawer", contained = false, showStep, doneWords, hide = [], checkoutWord = "", buyNowWord = "", onWide, orderTo, notice, onNoticeSeen, onFree, autoDiscounts, quick = false, basketAsked = 0, terms, policies = [], catList }: { /* the theme's switches (theme.fx): what its cart page has */ fx?: readonly ThemeFx[]; /* a line in another size or colour, from the cart itself (cartPick) */ moveLine?: (p: StoreProduct, from: { size?: string; colour?: string }, to: { size?: string; colour?: string }) => void; /* a ready theme's preview: its sample offers, where the store looking at it has none */ sampleOffers?: Coupon[]; /* goes up each time the store opens the panel to show the basket itself ("View cart"), whatever step it was left on */ basketAsked?: number; /* the store's published policies (returns, terms, privacy) in the visitor's language: links by the order button, the return policy on the thank-you. `href`: its own address (opens in a new tab, the checkout stays); else `onOpen` opens it in the store */ policies?: StorePolicyLink[]; /* his categories list: a discount on categories covers a product by either name of one, as the server reads it */ catList?: CategoryItem[]; /* «أوافق على الشروط» / "I agree to the terms" (designer: cart, cart.terms): a tick box the customer must tick before placing the order, with the store's words ("": the store's own) and a way to open the page it names */ terms?: { text: string; onOpen?: () => void; /* its own address: opens in a new tab instead, the checkout stays */ href?: string }; open: boolean; onClose: () => void; lang: Lang; lines: Line[]; products: StoreProduct[]; setQty: (p: StoreProduct, n: number, size?: string, colour?: string) => void; fd: FreeDelivery; priceLanguage: Lang; /* an order is in: which checkout it came from and the lines it holds, so only those leave the basket */ onCleared: (from: Checkout, ordered: readonly PricedLine[], sent: readonly PricedLine[]) => void; pickup?: boolean; ownFee?: number | "ask" | null; /* his own courier's cities as saved (none: all) */ ownCities?: string[]; shipMode: "own" | "seen" | null; chosenPays?: Payment[]; look?: CartStyle; /* drawn inside its box (the designer's preview) instead of over the window */ contained?: boolean; /* the designer's page menu: the step of the checkout to show (the thank-you with a sample order) */ showStep?: "cart" | "details" | "done"; /* the merchant's own thank-you title and message ("": the store's own words) */ doneWords?: { title: string; text: string }; /* the parts he switched off in the designer (suggestions, coupon box) */ hide?: CartPart[]; /* his own words for the Checkout button ("": the store's) */ checkoutWord?: string; /* his own words for the «اشترِ الآن» / "Buy it now" button, the title of its checkout too ("": the store's) */ buyNowWord?: string; orderTo?: string; /* lines a kept basket lost when the page opened again (visitorBasket.ts), and told once he has seen them */ notice?: LostLine[]; onNoticeSeen?: () => void; /* told the free delivery offer as this basket stands (FreeShown), so the store's bar and product page say what the cart does */ onFree?: (v: FreeShown) => void; /* the public store: its automatic discounts as the server sent them (server/storeOrders.ts publicDiscounts) */ autoDiscounts?: unknown[]; /* with Bastah Ship: the faster speeds his free delivery covers as saved (left out: Diwan's default) */ freeSpeeds?: string[]; ownOptions?: OwnSpeed[]; /* «اشترِ الآن» / "Buy it now": `lines` are the one product bought now (not the basket), the panel opens on the
     details, and the basket (kept on the server for reminders too) is left as it is */ quick?: boolean; /* the cart page under the store's header (config cart.page) */ page?: boolean; /* where that page opens: the products, or straight at his details ("Checkout" in the small "added" box) */ startAt?: "cart" | "details"; /* a design with a cart page: counts each opening (cartMoves.ts), so every one starts at `startAt`, its side panel too; left out: the cart opens at the step it was left on */ turn?: number; /* a menu, dropdown or search list open over the cart page takes this Escape: the cart stays */ holdEscape?: () => boolean; /* the side cart in front of a cart page (theme.fx cartFoot with cart.page): opens the page, from "View cart" and from its checkout button */ onWide?: () => void }) {
  const w = words[lang];
  /* the public store: after an order (or a "changed" answer) the store's products are read again, so what just sold out shows as sold out */
  const refreshStore = useVisitorRefresh();
  const ordersPaused = useVisitorStore()?.ordersPaused === true;
  const madeUp = useContext(MadeUpStore);
  /* Each checkout's own view: the step it is on, the lines the server (or the catalog) could not keep as they were at
     its last try (named for him), what changed, what stopped its last press and its thank-you. The basket's and "Buy it
     now"'s are kept apart (`which`), so nothing one does (a switch, an answer that comes back late) touches the other's.
     The setters below write to the checkout of the render they come from: an order's answer goes to the checkout that
     sent it, whichever is open by then. */
  const which: Checkout = quick ? "quick" : "basket";
  const page = pageIn && look === "luxe";
  /* what the theme's cart page has (config.ts themeFx) */
  const has = (x: ThemeFx) => page && fx.includes(x);
  const [views, setViews] = useState<Record<Checkout, CheckoutView>>(() => ({ basket: freshView(contained && showStep ? showStep : "cart"), quick: freshView("details") }));
  const view = views[which];
  const setView = (c: Checkout, v: Partial<CheckoutView> | ((x: CheckoutView) => Partial<CheckoutView>)) => setViews((m) => ({ ...m, [c]: { ...m[c], ...(typeof v === "function" ? v(m[c]) : v) } }));
  const { lost, step, sendErr, placed } = view;
  /* the store asked for the basket itself ("View cart" on the "added" box): never the details he left it on. A
     thank-you he has not seen yet stays: it is the only word that his order is in */
  const askedWas = useRef(basketAsked);
  useEffect(() => {
    if (askedWas.current === basketAsked) return;
    askedWas.current = basketAsked;
    setView("basket", (x) => (x.step === "details" ? { step: "cart" } : {}));
  }, [basketAsked]);
  const setLost = (v: LostLine[]) => setView(which, { lost: v });
  const setStep = (v: Step | ((x: Step) => Step)) => setView(which, (x) => ({ step: typeof v === "function" ? v(x.step) : v }));
  const setSendErr = (v: string) => setView(which, { sendErr: v });
  const setChanged = (v: ChangedNote) => setView(which, { changed: v });
  /* "Buy it now" starts again each time it opens and is gone once closed: an answer to one that is no longer open (or
     to an earlier one) shows nothing and changes nothing but its thank-you (see placeRemote) */
  const runs = useRef<Record<Checkout, number>>({ basket: 0, quick: 0 });
  const lostShown = [...(notice ?? []), ...lost];
  const lostWords = (l: LostLine) => {
    if (!l.name) return w.lostUnknown;
    const extra = [l.size, l.colour ? colourName(l.colour, lang) : ""].filter(Boolean).join(lang === "ar" ? "، " : ", ");
    const name = extra ? `${l.name} (${extra})` : l.name;
    return (l.qty > 0 ? w.lostFewer : w.lostGone).replace("{name}", name).replaceAll("{n}", String(l.qty));
  };
  /* the kept basket's note is his to read once: it goes when he closes the cart after seeing it */
  const noticeOpen = useRef(false);
  useEffect(() => {
    if (open && notice?.length) noticeOpen.current = true;
    else if (!open && noticeOpen.current) {
      noticeOpen.current = false;
      onNoticeSeen?.();
    }
  }, [open, notice, onNoticeSeen]);
  /* each checkout's lines as they are now, for an answer that comes back after he changed them */
  const linesNow = useRef<Record<Checkout, Line[]>>({ basket: [], quick: [] });
  linesNow.current[which] = lines;
  /* what is in the basket against what the store can sell now: each line it lost or cut */
  /* (`idIn`: a line's entry as the answer has it: a size renamed since this page opened has its new name there, and a
     product no longer sold in sizes or colours has none) */
  const idIn = (sizes: unknown, items: readonly PricedLine[]) => (l: Line) => {
    const it = items.find((x) => x.id === l.p.id);
    return lineId({ id: l.p.id, size: it && !it.size ? "" : sizeNow(sizes, l.p.id, l.size), colour: it && !it.colour ? "" : l.colour });
  };
  const lostOf = (fresh: Map<string, number>, id: (l: Line) => string): LostLine[] =>
    lines.flatMap((l) => {
      const q = fresh.get(id(l)) ?? 0;
      const c = colourOfLine(l);
      return q < l.qty ? [{ name: l.p.name, ...(l.size ? { size: l.size } : {}), ...(c ? { colour: { ar: c.ar, en: c.en } } : {}), qty: q }] : [];
    });
  /* the public store: prices the server answered with when they changed since the page opened (by product id) */
  const [priceFix, setPriceFix] = useState<Record<number, number>>({});
  const priceAt = (p: StoreProduct) => priceFix[p.id] ?? priceOf(p);
  /* the public store: the coupon's terms as the server gave them, the order being sent, why it was not, and what was placed */
  const [remoteCoupon, setRemoteCoupon] = useState<Coupon | null>(null);
  /* the public store: the automatic discounts as the server last answered them (a "changed" answer), and the ones it said
     this customer can't have (new or returning customers only, once per customer: components/discounts.ts) */
  const [autosFix, setAutosFix] = useState<Coupon[] | null>(null);
  const [notFor, setNotFor] = useState<string[]>([]);
  /* a code being checked by the server (its Apply button waits), and which ask is the newest */
  const [couponBusy, setCouponBusy] = useState(false);
  const couponAsk = useRef(0);
  /* ("slow": too many wrong codes from here, see couponSlow) */
  const [couponFail, setCouponFail] = useState<boolean | "slow">(false);
  const [sending, setSending] = useState(false);
  /* a send that takes long says it is still working, so the customer doesn't think the button did nothing */
  const [slowSend, setSlowSend] = useState(false);
  useEffect(() => {
    if (!sending) return setSlowSend(false);
    const id = window.setTimeout(() => setSlowSend(true), 3000);
    return () => window.clearTimeout(id);
  }, [sending]);
  const [agreed, setAgreed] = useState(false);
  /* (the receipt's lines as the server worked them out: the subtotal, the coupon's discount and the delivery, so they add
     up to the total; `feeOpen`: his own courier with no fee set, the store confirms it) */
  /* the public store: the delivery fee and free delivery offer as the server answered them, when they changed since the
     page opened (the cart then works its total out from these, as the server does) */
  /* (`fee` null: his own courier with no fee set, the store confirms it) */
  /* (`speed`: the faster Bastah Ship speed `fee` is the price of; left out: the standard fee) */
  const [termsFix, setTermsFix] = useState<{ fee: number | null; fd: FreeDelivery; speed?: string } | null>(null);
  /* the public store: the store's delivery cities (null: no home delivery), pickup and ways to pay as the server sent
     them with a refusal, when the merchant changed them since the page opened */
  const [choicesFix, setChoicesFix] = useState<{ cities: { en: string[]; ar: string[] } | null; pickup: boolean; pays: Payment[] } | null>(null);
  const pickup = choicesFix ? choicesFix.pickup : pickupSaved;
  const fd = termsFix?.fd ?? fdIn;
  /* the public store: this checkout's own key, kept until the order is in, so sending it again (its answer was lost)
     gets the same order back instead of a second one. It belongs to the order as it was sent (`fp`): a change to the cart
     or the details since makes a new key, so the edited order is not answered with the first one. Kept in this tab's
     storage too while it waits, so a reload during the send cannot place a second order (keptAttempt). The basket's
     checkout and "Buy it now" each have their own (`attempt` and `previous` below, per Checkout), so a "Buy it now" that
     got no answer never answers the basket's order, nor the other way round. A "Buy it now" of another product is another
     purchase (`of`): the first one's keys are never sent with it, they are only asked about once it is in. */
  const memory = useRef<Record<Checkout, { attempt: Attempt | null; previous: SentKey[] }>>({ basket: { attempt: null, previous: [] }, quick: { attempt: null, previous: [] } });
  /* whether two of them are of the same product: its size may have a new name since, or it is no longer sold in sizes or
     colours (safeOrder lineNow) */
  const ofNow = (of: string) => {
    const [, id, size, colour] = /^(-?\d+)\|([^]*)\|([a-z0-9]*)$/.exec(of) ?? [];
    return id ? lineId({ id: Number(id), ...lineNow(products.find((p) => p.id === Number(id)), { size, colour }) }) : of;
  };
  const sameOf = (a: string, b: string) => ofNow(a) === ofNow(b);
  /* the keys of the earlier sends of this checkout that got no answer: the order that was on its way when the page was
     reloaded, and a send that timed out (both tries) before he changed something small and pressed Place again. Sent
     along (`previous`) until an order is in, so if one of them got in it is the answer even when the order changed
     since (the stock or prices moved and the reloaded page cut it, an edit gives it a new key), never a second order. A send
     the server answered (refused, changed) is not kept: it is known not to be in (testing C-1). (`previous` in memory) */
  /* asked once the page opens: did it get in? Then the thank-you shows at once (lookedUp) instead of a cut basket */
  const [lookedUp, setLookedUp] = useState<{ order: PlacedAnswer; phone: string; email: string; pay: Pay | null; which: Checkout; of: string } | null>(null);
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  /* each send that got no answer, the latest first: the first one that got in is the thank-you */
  const lookUp = (from: Checkout, keys: readonly SentKey[], c: Record<string, unknown>) => {
    const ask = (key: string) =>
      sendChange(`/api/public/store/${encodeURIComponent(orderTo ?? "")}/orders`, "POST", { lookup: key, customer: { phone: str(c.phone, 20), email: str(c.email, ORDER_LIMITS.email) } }, { fresh: true }).then((r) => (r.ok ? (r.data as { result?: string; order?: PlacedAnswer } | null) : null));
    const pay0 = c.pay === "cliq" || c.pay === "cash" || c.pay === "card" ? c.pay : null;
    void (async () => {
      for (const { key, of } of [...keys].reverse()) {
        const j = await ask(key);
        if (j?.result === "ok" && j.order && typeof j.order.number === "number") return setLookedUp({ order: j.order, phone: str(c.phone, 20), email: str(c.email, ORDER_LIMITS.email), pay: pay0, which: from, of });
      }
    })().catch(() => {
      /* no answer: Place still sends `previous`, so the order is found then */
    });
  };
  useEffect(() => {
    if (!orderTo) return;
    const customerOf = (fp: string): Record<string, unknown> => {
      try {
        const o = JSON.parse(fp) as { customer?: unknown };
        return o.customer && typeof o.customer === "object" ? (o.customer as Record<string, unknown>) : {};
      } catch {
        return {};
      }
    };
    /* a "Buy it now" order on its way when the page was left: its keys go with the next "Buy it now" only, and if it got
       in its thank-you shows (the basket is left as it is) */
    const kept = keptAttempt(orderTo, "basket");
    const q = keptAttempt(orderTo, "quick");
    for (const [from, k] of [["basket", kept], ["quick", q]] as const) {
      const attempt = k?.key ? { key: k.key, of: k.of, fp: k.fp } : null;
      memory.current[from] = { attempt, previous: [...(k?.prev ?? []), ...(attempt ? [{ key: attempt.key, of: attempt.of }] : [])] };
    }
    /* his details from his last visit to this store, in this browser (a reload no longer loses what he typed) */
    const d = keptDetails(orderTo);
    if (memory.current.quick.previous.length) lookUp("quick", memory.current.quick.previous, { ...d, ...(q?.key ? customerOf(q.fp) : {}) });
    /* an order on its way when the page was left, or refused before it: his choices for it as he left them. The order as
       it was sent only fills what is not kept anywhere else, never over something he changed since */
    const was = kept?.key ? customerOf(kept.fp) : {};
    const c: Record<string, unknown> = { ...was, ...kept?.now };
    if (d || kept)
      setForm((f) => ({
        ...f,
        ...(kept ? { name: str(c.name, ORDER_LIMITS.name), phone: str(c.phone, 20), email: str(c.email, ORDER_LIMITS.email), city: str(c.city, 60), address: str(c.address, ORDER_LIMITS.address), note: str(c.note, ORDER_LIMITS.note), deliveryNote: str(c.deliveryNote, ORDER_LIMITS.deliveryNote) } : {}),
        ...d,
      }));
    if (c.contact === "email" || c.contact === "phone") setContact(c.contact);
    /* he gave only his email last time: the email stays his choice */
    else if (d && !d.phone?.trim() && d.email?.trim()) setContact("email");
    if (c.fulfil === "pickup" || c.fulfil === "delivery") setFulfil(c.fulfil);
    if (c.pay === "cliq" || c.pay === "cash" || c.pay === "card") setPay(c.pay);
    if (typeof c.speed === "string" && (SHIP_LEVELS.includes(c.speed as ShipLevel) || OWN_SPEED_ID.test(c.speed))) setSpeedPicked(c.speed);
    /* the code he applied before the reload, checked again (one he took off since is not kept, so it stays off) */
    const code = keptCoupon(orderTo);
    if (code) {
      setCouponText(code);
      void applyRemoteCoupon(code, true);
    }
    if (memory.current.basket.previous.length) lookUp("basket", memory.current.basket.previous, { ...d, ...was });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderTo]);
  /* a computer-wide screen: the large-window look (Misk) keeps its summary beside the products; narrower, the total and
     the next step stay at the bottom like the other looks instead of after every product (designer notes: hidden on a phone) */
  const [wideCart, setWideCart] = useState(true);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 768px)");
    const on = () => setWideCart(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  /* the designer's page menu picks the step shown */
  useEffect(() => {
    if (contained && showStep) setStep(showStep);
  }, [contained, showStep]);
  /* the cart opens where its button said: the products, or his details (before it is drawn, so the step it was left on
     doesn't show first). A thank-you not seen yet comes first. */
  useLayoutEffect(() => {
    if (open && (page || turn !== undefined) && !quick) setStep((x) => (x === "done" ? x : startAt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, startAt, turn]);
  /* the cart page starts at its top at each step: the form's first fields are never above the screen */
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (open && page && scroller.current) scroller.current.scrollTop = 0;
  }, [open, page, step, which]);
  /* "Buy it now" opens straight on the details, a new checkout each time (its own notes, none of an earlier one), and
     is gone once closed; the basket's view stays as it was, with its own notes (its thank-you waits to be seen) */
  const quickNow = useRef(quick);
  quickNow.current = quick;
  const quickWas = useRef(quick);
  useEffect(() => {
    if (quickWas.current === quick) return;
    quickWas.current = quick;
    runs.current.quick++;
    setView("quick", freshView("details"));
    setQuickDrop(false);
    setQuickWhy(null);
  }, [quick]);
  const [form, setForm] = useState(NO_DETAILS);
  /* how the store reaches him (owner, 15 Dec 2026): his phone or his email. A delivered order always needs the phone
     (the courier calls him), and so does every order while Diwan has email-only checkout off (email_checkout); then the
     email is an optional field under it. Worked out below, once the delivery choice is known (contact, sent). */
  const [contactRaw, setContact] = useState<"phone" | "email">("phone");
  /* what he types is kept for this store in this browser as he types it (not the note, which is for one order) */
  useEffect(() => {
    if (orderTo && form !== NO_DETAILS) keepDetails(orderTo, form);
  }, [orderTo, form]);
  /* What Bastah's staff set in Diwan (platform settings): the ways to pay that are on, and the flat delivery price of Bastah
     Ship. A merchant with his own courier charges his own fee instead (set on the Delivery page). Orders reaching the
     free delivery amount pay nothing either way */
  const platform = usePublicSettings();
  /* the ways Bastah has on that he chose (the server takes the same: safeOrder orderPays). After a refusal the server's
     list is already worked out from Diwan's current settings, so it is used as it is (this page's settings may be older) */
  const pays = choicesFix ? choicesFix.pays : orderPays(storePays(platform), chosenPays);
  /* home delivery as the server works it out (safeOrder storeDelivery): Bastah Ship's cities and price from Diwan, or
     his own courier's cities and fee; null when he has not chosen how he delivers (then only pickup, or no order) */
  const offer = storeDelivery(shipMode, { price: platform.dukkan_ship.price, cities: shipCityLists(platform) }, { fee: typeof ownFee === "number" ? ownFee : undefined, cities: ownCities });
  const canDeliver = choicesFix ? choicesFix.cities !== null : !!offer;
  const cities = (choicesFix ? choicesFix.cities : offer?.cities) ?? { en: [], ar: [] };
  /* how the order can reach him here; none: the store hasn't set up delivery, no order can be placed */
  const fulfils = storeFulfils(canDeliver, pickup);
  /* nothing in the cart is delivered to an address (codes, gift cards, services: safeOrder productShips): no delivery
     fee, no city, address or delivery choice, and the store's delivery setup does not matter. One that ships: as usual. */
  const ships = lines.some((l) => !l.p.noShip);
  const noDelivery = ships && fulfils.length === 0;
  /* Bastah Ship's delivery speeds for the city he chose, as the server works them out (safeOrder shipSpeeds): standard,
     and the faster ones Bastah's team has on, the merchant offers and run in that city (same day only before its cut-off,
     Jordan time). `now` moves on every minute while the cart is open, so same day goes at its cut-off without a reload.
     After a refusal the server's own list for that city is used (speedFix), and the settings are asked for again. */
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [open]);
  const [speedFix, setSpeedFix] = useState<{ city: string; speeds: SpeedOffer[] } | null>(null);
  /* the speed he picked, by its key (safeOrder speedKey: Bastah Ship's level, or his own courier option's id) */
  const [speedPicked, setSpeedPicked] = useState<string>("standard");
  const [fulfilRaw, setFulfil] = useState<Fulfil>("delivery");
  /* only a way the store offers: if it stops offering pickup the order is delivered, with no delivery it is picked up */
  const fulfil: Fulfil = fulfils.includes(fulfilRaw) ? fulfilRaw : fulfils[0] ?? "delivery";
  /* the server's Jordan time, once it answered (storeClock.ts): the one timed discounts and same day are offered by */
  useStoreClock();
  const bastahDelivers = shipMode === "seen" && canDeliver && ships && fulfil === "delivery";
  /* his own courier takes it: his own delivery options, when he added some and Diwan has them on (safeOrder ownSpeeds) */
  const ownDelivers = shipMode === "own" && !!offer && canDeliver && ships && fulfil === "delivery";
  const cityOk = isCity(form.city, cities);
  const speeds: SpeedOffer[] =
    (!bastahDelivers && !ownDelivers) || !cityOk ? []
    : speedFix && speedFix.city === form.city ? speedFix.speeds
    : bastahDelivers ? shipSpeeds(platform.dukkan_ship, form.city, rightTime(now))
    : ownSpeeds({ options: ownOptions }, offer?.fee ?? null, platform.dukkan_ship.rules);
  /* the speed he picked while this city has it; otherwise standard (said under the choice: speedGone) */
  const speed = speeds.find((x) => speedKey(x) === speedPicked) ?? speeds[0] ?? null;
  const fast = speed && speedKey(speed) !== "standard" ? speed : null;
  const speedGone = !!speeds.length && speedPicked !== "standard" && !fast;
  /* every speed this cart has offered, by key: a speed that went is still named (speedGone) */
  const seenSpeeds = useRef<Record<string, SpeedOffer>>({});
  for (const o of speeds) seenSpeeds.current[speedKey(o)] = o;
  /* the speeds his free delivery covers (standard always; the others he chose, or Diwan's default: safeOrder
     freeKeys), the same on the server: a free delivery discount takes nothing off a speed it does not cover */
  const freeOn = freeKeys(shipMode, { free: freeSpeeds, options: ownOptions }, platform.dukkan_ship.rules);
  const covered = freeCovers(freeOn, speed);
  /* the delivery fee and free delivery offer the server answered with apply to the speed they were for */
  const feeTerms = termsFix && (termsFix.speed ?? "standard") === (fast ? speedKey(fast) : "standard") ? termsFix : null;
  /* his own courier and no fee ever set: no fee is charged and the cart says the store confirms it (never a false "Free") */
  const feeAsk = feeTerms ? feeTerms.fee === null : !fast && !!offer && offer.fee === null;
  const DELIVERY_FEE = feeAsk ? 0 : feeTerms?.fee ?? fast?.fee ?? offer?.fee ?? 0;
  /* the phone is a must: something is delivered to him, or Diwan has email-only checkout off. Otherwise he chooses
     phone or email, and only the one he chose is sent */
  const phoneMust = (ships && fulfil === "delivery") || !platform.email_checkout.on;
  const contact: "phone" | "email" = phoneMust ? "phone" : contactRaw;
  /* (a kept city the store no longer delivers to is no city: the list shows its prompt and he is asked to choose) */
  const given = cityOk || !form.city ? form : { ...form, city: "" };
  const sent = phoneMust ? given : contact === "phone" ? { ...given, email: "" } : { ...given, phone: "" };
  /* the public store: the basket is kept on the server too once he typed a valid email or mobile, so the store can
     remind him of it if he leaves (visitorCart.ts); not while an order is on its way or just placed */
  const serverCart = useServerCart(orderTo, lines.map((l) => ({ id: l.p.id, qty: l.qty, ...(l.size ? { size: l.size } : {}), ...(l.colour ? { colour: l.colour } : {}) })), sent, lang, sending || step === "done" || quick);
  const [payPicked, setPay] = useState<Pay>("cliq");
  /* from the first press of Place until an order is in, his choices for it are kept in this tab as he changes them, so a
     reload brings back the newest (checkoutAttempt.ts; before it nothing is kept) */
  const choicesNow = { note: form.note, deliveryNote: form.deliveryNote, fulfil: fulfilRaw, contact: contactRaw, pay: payPicked, speed: speedPicked };
  useEffect(() => {
    if (orderTo && form !== NO_DETAILS) keepNow(orderTo, "basket", choicesNow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderTo, form, fulfilRaw, contactRaw, payPicked, speedPicked]);
  /* a way to pay switched off in Diwan while the page is open is never kept: the first one still on is chosen */
  const pay: Pay | null = pays.includes(payPicked) ? payPicked : pays[0] ?? null;
  const [errors, setErrors] = useState<Partial<Record<"name" | "phone" | "email" | "city" | "address", string>>>({});
  const [doneId, setDoneId] = useState(0);
  /* he signed out or deleted his account: this checkout, still on the page, starts again with none of his details, and its
     basket under a new key (the cart he left stays on the server as it is) */
  const { restart } = serverCart;
  useEffect(() => {
    if (!orderTo) return;
    return onForgotten(() => {
      memory.current = { basket: { attempt: null, previous: [] }, quick: { attempt: null, previous: [] } };
      restart();
      setForm(NO_DETAILS);
      setErrors({});
    });
  }, [orderTo, restart]);
  const changed = view.changed === true ? { why: "items" as const } : view.changed || null;
  /* one order per press, even when the button is pressed again before the page updates */
  const placing = useRef(false);
  /* the preview's order of each checkout, until it is in: sent again (its answer was lost) it is the same order */
  const previewIds = useRef<Partial<Record<Checkout, { run: number; id: string }>>>({});
  const panel = useRef<HTMLDivElement>(null);

  /* Escape closes it (one that already cleared the header's search, or closes something open over the cart page, is not
     for the cart) */
  const escape = useRef({ onClose, holdEscape });
  escape.current = { onClose, holdEscape };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(turn !== undefined && e.defaultPrevented) && !escape.current.holdEscape?.()) escape.current.onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  /* Opening takes the keyboard into the panel, once (not again at each change of the basket); closing gives it back to
     what opened it, or to the store's cart button when that is gone (the "added" box). In the designer the preview stays
     where it is (focus would scroll it). */
  useEffect(() => {
    if (!open || contained) return;
    const box = panel.current;
    const from = document.activeElement;
    box?.focus();
    return () => {
      const at = document.activeElement;
      if (at && at !== document.body && !box?.contains(at)) return;
      const back = [from, ...Array.from(document.querySelectorAll("[data-open-cart]"))].find((e): e is HTMLElement => e instanceof HTMLElement && e !== document.body && e.isConnected && !box?.contains(e) && e.getClientRects().length > 0);
      back?.focus({ preventScroll: true });
    };
  }, [open, contained]);
  /* Tab stays inside the open panel (not on a cart page, where the store's header stays in use): one step past either end (the two guards around its content) goes to the other end */
  const wrapFocus = (end: "first" | "last") => {
    const list = Array.from(panel.current?.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)") ?? []).filter((e) => e.tabIndex >= 0 && e.getClientRects().length > 0);
    (end === "first" ? list[0] : list[list.length - 1])?.focus();
  };
  const guard = (to: "first" | "last") => open && !contained && !page && <span tabIndex={0} aria-hidden className="fixed h-px w-px opacity-0" onFocus={() => wrapFocus(to)} />;
  /* the thank-you goes once he has seen it: closed after it showed, the cart opens on the basket again. An order
     that came in while the cart was closed (he closed it while it was being sent) keeps its thank-you for when he
     opens it again. */
  const doneSeen = useRef<Checkout | null>(null);
  useEffect(() => {
    if (step !== "done") doneSeen.current = null;
    else if (open) doneSeen.current = which;
    else if (doneSeen.current === which) setStep("cart");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, which]);

  /* The coupon: what he types, the code taken, and why a code was refused */
  const [couponText, setCouponText] = useState("");
  const [coupon, setCoupon] = useState("");
  const [couponErr, setCouponErr] = useState<CouponRefusal | null>(null);
  /* the code this checkout uses: "Buy it now" carries the basket's code (owner, decision #1, 17 Dec 2026), shown there
     with a Remove that leaves it out of that order only (`quickDrop`, back each time Buy it now opens): the basket keeps
     it. The server checks it as it checks the basket's. */
  const [quickDrop, setQuickDrop] = useState(false);
  /* why the store refused that code for this "Buy it now" (placing it, or the preview's own check): it is dropped from
     this order only and the reason shows where the code was; the basket's code, its notes and its step stay as they are */
  const [quickWhy, setQuickWhy] = useState<CouponRefusal | "slow" | null>(null);
  const dropQuickCode = (why: CouponRefusal | "slow") => {
    setQuickDrop(true);
    setQuickWhy(why);
    setSendErr(w.changedTotal);
  };
  const code = quick && quickDrop ? "" : coupon;
  /* the public store: the code taken is kept for the visit (keptCoupon); removed, used by an order, or refused when it
     was checked again after a reload, it goes */
  const keptCode = useRef("");
  useEffect(() => {
    if (!orderTo) return;
    if (coupon) {
      keepCoupon(orderTo, coupon);
      keptCode.current = coupon;
    } else if (keptCode.current || couponErr) {
      keepCoupon(orderTo, "");
      keptCode.current = "";
    }
  }, [orderTo, coupon, couponErr]);

  /* each amount on its own, as on the product cards (parts.tsx money): a whole one whole ("22"), any other with two
     decimals ("18.50"), whatever the amounts next to it */
  const amount = (n: number) => jodText(n, priceLanguage, { within: lang });
  /* the discounts' names one after the other, with the page's own comma («، » in Arabic, ", " in English) */
  const namesShown = (list: Named[]) => list.map((a, i) => <span key={i}>{i > 0 && (lang === "ar" ? "، " : ", ")}{a.code ? <span dir="ltr" className="font-bold">{a.code}</span> : <bdi className="font-bold">{appliedLabel(a)}</bdi>}</span>);
  /* a product's price or line: one sold for nothing says so (freeWord) rather than "0 JOD"; totals stay amounts */
  const itemAmount = (n: number) => (n === 0 ? freeWord(priceLanguage) : amount(n));
  /* kept to the fils like the server's (safeOrder priceCart), so the coupon's minimum, its percent and the free delivery
     amount are tested on the same number on both sides (3 x 5.35 adds up to 16.049999… unrounded) */
  const subtotal = roundFils(lines.reduce((s, l) => s + l.qty * priceAt(l.p), 0));
  /* the discounts: the merchant's own as saved in his browser, or on the public store the automatic ones it sent and the
     code the server accepted (components/discounts.ts works out which the cart gets, as the server does) */
  const autos = (): Coupon[] => autosFix ?? sentDiscounts(autoDiscounts);
  const couponList = (): Coupon[] => (orderTo ? [...(remoteCoupon ? [remoteCoupon] : []), ...autos()] : sampleOffers?.length ? sampleOffers : storeCoupons());
  const discountInput = (list: Coupon[], code: string, sub: { id: number; qty: number; price: number }[]): DiscountInput => ({
    list,
    code: code || undefined,
    lines: sub.map((l) => {
      const p = products.find((x) => x.id === l.id);
      /* the categories as saved (catsSaved: the store may name them in the other language), as the server matches them */
      return { id: l.id, qty: l.qty, price: l.price, cats: p ? p.catsSaved ?? p.categories ?? [p.category] : [] };
    }),
    /* free delivery covers the speeds the store chose (standard always: freeCovers); another speed is charged its
       price, as the server does */
    delivery: ships && fulfil === "delivery" && covered,
    city: cityOk ? form.city : "",
    fee: feeAsk ? null : DELIVERY_FEE,
    customer: null,
    features: platform.discount_features,
    skip: notFor,
    catList,
    ...discountNow(),
  });
  /* the discounts taken are worked out again whenever the basket changes (a code may fall under its minimum) */
  const dz = priceDiscounts(discountInput(couponList(), code, lines.map((l) => ({ id: l.p.id, qty: l.qty, price: priceAt(l.p) }))));
  const cp = code ? (dz.coupon ? { ok: true as const, coupon: dz.coupon } : { ok: false as const, why: dz.refusal ?? "unknown" }) : null;
  const discount = dz.discount;
  /* (the free delivery line counts what the products come to after the discounts, as the server does) */
  const afterCoupon = roundFils(subtotal - discount);
  const freeNow = dz.freeDelivery;
  /* whether a speed would be free if he picked it (its price on the speed choice): one free delivery covers, with the
     discounts worked out again at that speed's fee */
  const freeFor = (o: SpeedOffer): boolean =>
    o === speed ? freeNow : freeCovers(freeOn, o) && priceDiscounts({ ...discountInput(couponList(), code, lines.map((l) => ({ id: l.p.id, qty: l.qty, price: priceAt(l.p) }))), delivery: ships && fulfil === "delivery", fee: o.open ? null : o.fee }).freeDelivery;
  /* how much more gets it free delivery, tried on the same discounts, as a delivered order (moreForFree: null when no
     amount does, and then none is said, here or on the store's bar and product page, which are told by onFree) */
  const freeInput = { ...discountInput(couponList(), code, lines.map((l) => ({ id: l.p.id, qty: l.qty, price: priceAt(l.p) }))), delivery: true };
  const freeOffer = fd.on && canDeliver && covered;
  const freeLeft = freeOffer ? moreForFree(freeInput) : null;
  const freeFrom = freeOffer ? moreForFree({ ...freeInput, lines: [], code: undefined }) : null;
  const freeMiss: FreeMiss = !fd.on || !ships || fulfil === "pickup" || freeNow ? "" : !covered ? "speed" : freeLeft === null && discount > 0 ? "comb" : "";
  useEffect(() => onFree?.({ left: freeLeft, from: freeFrom, miss: freeMiss }), [freeLeft, freeFrom, freeMiss, onFree]);
  /* A code taken that takes nothing off this order (free delivery on a pickup, another city, a speed or fee it doesn't
     cover; a product code a better discount beats): it stays taken (it counts once it fits), the other discounts stay as
     without it, and he is told why, so it never looks applied and then quietly goes at checkout (the server places the
     order without it) */
  const shipCode = cp?.ok && dz.waits ? cp.coupon : null;
  const shipCodeNote = ((): string => {
    if (!shipCode) return "";
    const named = (t: string) => t.replace("{code}", shipCode.code);
    if (discountType(shipCode) !== "ship") return named(w.codeNothing);
    if (!ships) return named(w.shipCodeNone);
    if (fulfil === "pickup") return named(w.shipCodePickup);
    const cityIdx = KNOWN_CITIES.en.includes(form.city) ? KNOWN_CITIES.en.indexOf(form.city) : KNOWN_CITIES.ar.indexOf(form.city);
    const keys = shipCode.cities ?? [];
    if (keys.length && (cityIdx < 0 || !keys.includes(KNOWN_CITIES.en[cityIdx]))) {
      const names = keys.map((k) => (KNOWN_CITIES.en.indexOf(k) < 0 ? k : KNOWN_CITIES[lang][KNOWN_CITIES.en.indexOf(k)]));
      return named(w.shipCodeCity).replace("{cities}", names.join(lang === "ar" ? "، " : ", "));
    }
    if (!covered) return named(w.shipCodeSpeed);
    if (shipCode.cap && (feeAsk || DELIVERY_FEE > shipCode.cap)) return named(w.shipCodeCap).replace("{cap}", amount(shipCode.cap));
    return named(w.shipCodeFree);
  })();
  /* a free delivery reached that leaves some speed out: the speed choice names the ones it covers */
  const freeSome = speeds.length > 1 && speeds.some(freeFor) && !speeds.every((o) => freeCovers(freeOn, o));
  const delivery = !ships || freeNow || fulfil === "pickup" ? 0 : DELIVERY_FEE;
  /* (a speed free delivery does not cover gets none: discountInput leaves delivery out for it, as the server does)
     a delivery that is not free by a discount or pickup, with no fee set: the store confirms the fee */
  const feeOpen = feeAsk && !(!ships || freeNow || fulfil === "pickup");
  const total = roundFils(subtotal - discount + delivery);
  /* in the basket, a store that also lets him pick up for free: no delivery fee is added before he chooses at checkout
     (designer notes: the cart added 3 JOD delivery though he may pick up); the total says it is before delivery */
  const wayLater = step === "cart" && fulfils.includes("pickup") && fulfils.includes("delivery") && fulfil === "delivery" && delivery > 0 && !feeOpen;
  /* a code as the discounts take it (refused: why) */
  const tryCode = (list: Coupon[], code: string) => priceDiscounts(discountInput(list, code, lines.map((l) => ({ id: l.p.id, qty: l.qty, price: priceAt(l.p) }))));
  /* the mobile or email changed: the server's "not for this customer" was about the one before */
  useEffect(() => setNotFor([]), [form.phone, form.email]);
  const applyCoupon = () => {
    if (!couponText.trim()) return;
    if (orderTo) return void applyRemoteCoupon(couponText);
    const r = tryCode(storeCoupons(), couponText);
    if (r.coupon) {
      setCoupon(r.coupon.code);
      setCouponText("");
      setCouponErr(null);
    } else setCouponErr(r.refusal ?? "unknown");
  };
  /* A code he applied under its minimum, once the basket reaches it: taken, as the note promised ("Add … more to use
     it"). One whose terms are not known here any more (the server refused it while placing): the note goes with the first
     change of the basket, as it may no longer be true. */
  const minSeen = useRef(subtotal);
  useEffect(() => {
    const moved = minSeen.current !== subtotal;
    minSeen.current = subtotal;
    if (couponErr !== "min" || coupon || quick) return;
    const r = couponText.trim() ? tryCode(couponList(), couponText) : null;
    if (r?.coupon) {
      setCoupon(r.coupon.code);
      setCouponText("");
      setCouponErr(null);
    } else if (moved && r?.refusal !== "min") setCouponErr(null);
  });
  /* The public store: the server checks the code against the store's coupons and answers its terms, so the cart can
     show the discount as the basket changes (placing the order checks it again) */
  /* `keep`: an order's coupon taken back after a reload, kept even while the basket is still loading (its minimum is
     checked again as the basket changes, like any coupon taken) */
  const applyRemoteCoupon = async (typed: string, keep = false) => {
    setCouponFail(false);
    /* only the answer to the code asked last counts: a slower answer to an earlier code can't show next to it */
    const n = ++couponAsk.current;
    setCouponBusy(true);
    try {
      const r = await sendChange(`/api/public/store/${encodeURIComponent(orderTo ?? "")}/coupon`, "POST", { code: typed }, { fresh: true });
      const j = (r.data ?? {}) as { result?: string; why?: CouponRefusal; coupon?: unknown };
      if (n !== couponAsk.current) return;
      const c = j.result === "ok" && j.coupon && typeof j.coupon === "object" ? cleanCoupon(j.coupon as Record<string, unknown>) : null;
      if (c) {
        /* its minimum is checked here, against this basket */
        const r2 = tryCode([c, ...autos()], c.code);
        setRemoteCoupon(c);
        if (r2.coupon || keep) {
          setCoupon(c.code);
          setCouponText("");
          setCouponErr(null);
        } else setCouponErr(r2.refusal ?? "unknown");
      } else if (j.result === "refused" && j.why) setCouponErr(j.why);
      else setCouponFail(j.result === "slow-down" ? "slow" : true);
    } catch {
      if (n === couponAsk.current) setCouponFail(true);
    } finally {
      if (n === couponAsk.current) setCouponBusy(false);
    }
  };

  /* The public store: the order goes to Bastah's server, which prices it again from the store's saved products. It
     answers with the order, or with the cart priced again (stock or a price changed), a refused coupon or the fields
     to fix. `shown`: the total the customer sees, so a price changed since the page opened is never charged unseen. */
  /* after an order from `done` that used `orderCode`: "Buy it now" leaves the basket's own state alone (its price notes,
     the discounts it can't have and its code) unless basketKeepsCode says the code goes; the live store and the
     preview both end an order here */
  function settleBasketCode(done: Checkout, orderCode: string | null | undefined) {
    if (basketKeepsCode(done, orderCode, coupon)) return;
    setCoupon("");
    setRemoteCoupon(null);
    setNotFor([]);
    setCouponErr(null);
    setPriceFix({});
  }
  /* the order is in: its thank-you, and the next checkout is a new one */
  /* Only what the order holds leaves the basket, so what he added while it was being sent (or looked for) stays. `done`:
     the checkout the order came from: a "Buy it now" order never takes anything out of the basket, nor ends its cart on
     the server unless all of it is in the order. `live`: that checkout is still the one it was sent from (a "Buy it now" closed since, or a reloaded
     page's, is not). `of`: what it was of (checkoutAttempt.ts SentKey). `ordered`: the lines as sent, for an older answer that does not list them and for a size renamed since. */
  function shownPlaced(got: PlacedAnswer, phoneIn: string, emailIn: string, payIn: Pay | null, done: Checkout, of: string, live: boolean, ordered: readonly PricedLine[] = []) {
    const mobile = jordanMobile(phoneIn);
    /* a correction the order couldn't take: who it really reaches, never what he typed */
    const kept = got.contact && typeof got.contact === "object" ? (got.contact as { phone?: unknown; email?: unknown }) : null;
    const items = got.items ?? [];
    const num = (v: unknown, or: number) => (typeof v === "number" && Number.isFinite(v) ? v : or);
    /* his own courier's option, as the server named it ({ en, ar } he wrote) */
    const nm = got.speedName && typeof got.speedName === "object" ? (got.speedName as Record<string, unknown>) : null;
    const gotName = nm && typeof nm.en === "string" && typeof nm.ar === "string" ? { en: nm.en.slice(0, 60), ar: nm.ar.slice(0, 60) } : null;
    /* an older answer without the lines: what this cart showed */
    const order: Placed = {
      nextLater: got.nextLater === true,
      number: got.number,
      items,
      subtotal: num(got.subtotal, roundFils(items.reduce((n, it) => n + it.qty * it.price, 0))),
      discount: num(got.discount, discount),
      coupon: typeof got.coupon === "string" && got.coupon ? got.coupon : got.coupon === null ? null : cp?.ok ? cp.coupon.code : null,
      /* an older answer without them: the code it names (shown alone, as before) */
      named: Array.isArray(got.discounts) ? namedOf(got.discounts) : typeof got.coupon === "string" && got.coupon ? [{ code: got.coupon, name: "" }] : [],
      delivery: num(got.delivery, delivery),
      fulfil: got.fulfil === "pickup" || got.fulfil === "delivery" ? got.fulfil : fulfil,
      feeOpen: typeof got.feeOpen === "boolean" ? got.feeOpen : feeOpen,
      total: got.total,
      phone: kept ? str(kept.phone, 40) : mobile ? `0${mobile}` : phoneIn.trim(),
      email: kept ? str(kept.email, ORDER_LIMITS.email) : emailIn.trim().toLowerCase(),
      /* (as the order has it: an earlier send that got in may have had another) */
      pay: got.pay === "cliq" || got.pay === "cash" || got.pay === "card" ? got.pay : payIn,
      /* something in it is delivered (the lines it holds, not this basket: a reloaded page's basket may differ) */
      ships: items.length ? items.some((it) => !products.find((p) => p.id === it.id)?.noShip) : ships,
      /* Bastah Ship's level, or (his own courier's option, named by the server) the faster truck's picture */
      speed: SHIP_LEVELS.includes(got.speed as ShipLevel) ? (got.speed as ShipLevel) : gotName ? "express" : null,
      speedName: gotName ? gotName[lang] : SHIP_LEVELS.includes(got.speed as ShipLevel) ? LEVEL_NAMES[got.speed as ShipLevel][lang] : "",
      /* the time the speed showed when it was picked (a reloaded page's order: the time offered now) */
      speedTime: speeds.find((x) => speedKey(x) === got.speed)?.time[lang] ?? "",
    };
    /* its thank-you shows in the checkout it came from, which starts again (its notes go). A "Buy it now" no longer open
       shows its thank-you the next time the cart opens, over the basket, whose own notes and lines stay as they are */
    const shownIn: Checkout = done === "quick" && !live ? "basket" : done;
    setView(shownIn, shownIn === done ? { placed: order, step: "done", sendErr: "", lost: [], changed: false } : { placed: order, step: "done" });
    /* (a "Buy it now" of another product stays: it is not known to be in) */
    const m = memory.current[done];
    memory.current[done] = { attempt: m.attempt && sameOf(m.attempt.of, of) ? null : m.attempt, previous: m.previous.filter((k) => !sameOf(k.of, of)) };
    keepAttempt(orderTo ?? "", done, memory.current[done].attempt, memory.current[done].previous);
    /* the order ended this basket's cart on the server: the next basket is a new one ("Buy it now" leaves the basket's) */
    if (done === "basket") serverCart.restart();
    setTermsFix(null);
    settleBasketCode(done, got.coupon);
    /* its note was for that order: the next one starts without it */
    if (done === "basket") setForm((f) => ({ ...f, note: "" }));
    /* (a "Buy it now" no longer open has nothing left to empty: it never comes back) */
    if (done === "basket" || live) onCleared(done, items.length ? items : ordered, ordered);
    void refreshStore?.();
  }
  /* the reloaded page's order got in: its thank-you, shown when the cart opens (as after any order) */
  useEffect(() => {
    if (!lookedUp) return;
    setLookedUp(null);
    shownPlaced(lookedUp.order, lookedUp.phone, lookedUp.email, lookedUp.pay, lookedUp.which, lookedUp.of, lookedUp.which === "basket");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookedUp]);

  const placeRemote = async (shown: number) => {
    placing.current = true;
    setSending(true);
    setSendErr("");
    /* (why "slow": this visitor can't try codes for a while, see couponSlow) */
    let j: { result?: string; order?: PlacedAnswer; items?: PricedLine[]; sizes?: unknown; why?: CouponRefusal | "slow"; fields?: string[]; terms?: { fee?: unknown; freeDelivery?: { on?: unknown; min?: unknown }; coupon?: unknown; discounts?: unknown; speed?: unknown; notFor?: unknown }; clock?: unknown; choices?: unknown } = {};
    let status = 0;
    /* the order itself (what he chose and typed): the same order keeps its key, any change gets a new one */
    const order = {
      lines: lines.map((l) => ({ id: l.p.id, qty: l.qty, ...(l.size ? { size: l.size } : {}), ...(l.colour ? { colour: l.colour } : {}) })),
      /* the Bastah Ship speed only when Bastah Ship takes it to him (the server prices it and checks it is his to have) */
      /* (or his own courier's option, by its id, when his courier takes it) */
      customer: { ...sent, contact, fulfil, pay, ...((bastahDelivers || ownDelivers) && speed ? { speed: speedKey(speed) } : {}) },
      ...(cp?.ok ? { coupon: cp.coupon.code } : {}),
    };
    const fp = JSON.stringify(order);
    /* this checkout's own memory (the basket's, or "Buy it now"'s): the other's keys are never sent */
    const mine = which;
    const run = runs.current[mine];
    const m = memory.current[mine];
    const of = mine === "quick" ? lines.map(ofLine).join() : "";
    if (m.attempt?.fp !== fp) m.attempt = { key: checkoutKey(), of, fp };
    const attempt = m.attempt;
    const prev = m.previous.filter((k) => sameOf(k.of, of) && k.key !== attempt.key).map((k) => k.key);
    keepAttempt(orderTo ?? "", mine, attempt, m.previous);
    if (mine === "basket") keepNow(orderTo ?? "", mine, choicesNow);
    /* one send, given up after a while; with no answer at all it is sent once more with the same key (if the first one
       got in, the server answers with that order, never a second one) */
    let timedOut = false;
    const send = async (): Promise<boolean> => {
      status = 0;
      timedOut = false;
      const stop = new AbortController();
      const timer = window.setTimeout(() => stop.abort(), SEND_TIMEOUT);
      try {
        const r = await fetch(`/api/public/store/${encodeURIComponent(orderTo ?? "")}/orders`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          /* `cart`: the key of the basket kept on the server (visitorCart.ts), so the order marks it recovered, and
             `cartLink`: the reminder's link it was brought back with, so the cart that link names is recovered too; `lang`:
             the language he shops in, which his order emails come in (server/orderNotices.ts); `quick`: "Buy it now", so
             the order leaves the basket's cart open (server/storeCarts.ts cartsRecovered); `feeOpen`: he was told the
             store confirms the delivery fee, never "free" (the total is the same either way) */
          body: JSON.stringify({ ...order, expect: shown, feeOpen, attempt: attempt.key, ...(prev.length ? { previous: prev } : {}), ...(orderTo && !quick ? { cart: cartKey(orderTo), ...(cartLinkOf(orderTo) ? { cartLink: cartLinkOf(orderTo) } : {}) } : {}), ...(quick ? { quick: true } : {}), lang }),
          signal: stop.signal,
        });
        const body = (await r.json().catch(() => null)) as typeof j | null;
        /* a success whose body was cut off on the way: the order is in, but not which one, so it is asked again */
        if (r.ok && !orderAnswered(r.status, body)) {
          timedOut = stop.signal.aborted;
          return false;
        }
        status = r.status;
        j = body && typeof body === "object" ? body : {};
        return true;
      } catch {
        /* no answer: offline, the server is restarting, or it took too long */
        timedOut = stop.signal.aborted;
        return false;
      } finally {
        window.clearTimeout(timer);
      }
    };
    const first = await send();
    if (!first) {
      await new Promise((r) => setTimeout(r, 1500));
      await send();
    }
    placing.current = false;
    setSending(false);
    /* no answer to either try, or only a server error (a gateway that gave up waiting): the order may have got in all
       the same, so its key goes along with the next send even if he changes something before it (a new key then) */
    const m2 = memory.current[mine];
    /* (kept too when only the first try got no answer: it may still reach the server after the second was refused) */
    const answered = orderAnswered(status, j);
    if ((!first || !answered) && !m2.previous.some((k) => k.key === attempt.key)) m2.previous = [...m2.previous, { key: attempt.key, of }].slice(-5);
    /* refused: what was sent is not what he will send next, so a reload doesn't bring it back */
    if (answered && !(j.result === "ok" && j.order)) attemptRefused(orderTo ?? "", mine, m2.previous);
    /* the answer belongs to the checkout that sent it (the setters here write to its own view). A "Buy it now" closed
       while it was being sent (or one opened since in its place) is gone: only its order's thank-you is shown, nothing
       else of its answer, and it never comes back */
    const live = mine === "basket" || (quickNow.current && runs.current.quick === run);
    if (j.result === "ok" && j.order) {
      const others = m2.previous.filter((k) => !sameOf(k.of, of));
      shownPlaced(j.order, sent.phone, sent.email, pay, mine, of, live, lines.map((l) => ({ id: l.p.id, name: l.p.name, qty: l.qty, price: priceAt(l.p), ...(l.size ? { size: l.size } : {}), ...(((c) => (c ? { colour: { id: c.id, ar: c.ar, en: c.en, hex: c.hex } } : {}))(colourOfLine(l))) })));
      /* an earlier "Buy it now" of something else that got no answer: did it get in too? Its own thank-you waits in the
         cart (never over this one's, waiting there because it was closed) */
      if (live && others.length) lookUp(mine, others, { ...sent, pay });
      return;
    }
    if (!live) return;
    if (j.result === "changed" && Array.isArray(j.items)) {
      /* the cart as the store can sell it now: quantities cut to the stock, sold out products out, today's prices */
      const fresh = new Map(j.items.map((it) => [lineId(it), it.qty]));
      const answeredAs = idIn(j.sizes, j.items);
      setLost(lostOf(fresh, answeredAs));
      /* (only the lines it could not keep, and never more than he has now: he may have changed the basket meanwhile) */
      lines.forEach((l) => {
        const left = fresh.get(answeredAs(l)) ?? 0;
        const has = linesNow.current[mine].find((x) => ofLine(x) === ofLine(l))?.qty ?? 0;
        if (left < l.qty && left < has) setQty(l.p, left, l.size, l.colour);
      });
      /* and the store's products read again: sold out ones show as sold out on the page too */
      void refreshStore?.();
      setPriceFix((m) => ({ ...m, ...Object.fromEntries(j.items!.map((it) => [it.id, it.price])) }));
      /* and the store's delivery fee, free delivery offer and coupon as they are now, so the total shown is the one the
         server charges and the next try goes through */
      const t = j.terms;
      /* (a fee of null: his own courier with no fee set) */
      const tSpeed = typeof t?.speed === "string" && t.speed !== "standard" && (SHIP_LEVELS.includes(t.speed as ShipLevel) || OWN_SPEED_ID.test(t.speed)) ? t.speed : undefined;
      if (t && (typeof t.fee === "number" || t.fee === null) && t.freeDelivery && typeof t.freeDelivery.min === "number") setTermsFix({ fee: t.fee, fd: { on: t.freeDelivery.on === true, min: t.freeDelivery.min }, ...(tSpeed ? { speed: tSpeed } : {}) });
      /* the server's Jordan time: timed discounts are priced by it from now on, so a phone with another time is not
         refused again for the same total */
      heardClock(j.clock);
      /* a speed's price or which discounts are allowed may have changed in Diwan: whatever the order, the page asks for
         Bastah's settings again */
      void refreshPublicSettings(true);
      const c = t?.coupon && typeof t.coupon === "object" ? cleanCoupon(t.coupon as Record<string, unknown>) : null;
      if (c) setRemoteCoupon(c);
      /* the automatic discounts as they are now, and the ones this customer can't have */
      const autosNow = Array.isArray(t?.discounts) ? sentDiscounts(t.discounts) : null;
      if (autosNow) setAutosFix(autosNow);
      const notForNow = Array.isArray(t?.notFor) ? t.notFor.filter((x): x is string => typeof x === "string") : [];
      setNotFor(notForNow);
      /* What changed, so he is told the right thing: a product (one gone, fewer in stock, or a new price) and/or the
         delivery price. The delivery is worked out for the new basket twice, with the terms the page had and with the
         store's terms now: only a difference between those two is the delivery price changing (a basket that falls
         under the free delivery amount because a product changed is a product change). */
      const items = j.items;
      const goods = items.length !== lines.length || lines.some((l) => {
        const it = items.find((x) => lineId(x) === answeredAs(l));
        return !it || it.qty !== l.qty || Math.abs(it.price - priceAt(l.p)) > 0.0005;
      });
      /* (the new basket still has something delivered to an address) */
      const newShips = items.some((it) => !products.find((p) => p.id === it.id)?.noShip);
      const cNow = c ?? (cp?.ok ? cp.coupon : null);
      /* the delivery for the new basket with these discounts and this fee (null: the store confirms it): 0 when free */
      const deliveryWith = (fee: number | null, list: Coupon[]) => {
        if (!newShips || fulfil === "pickup") return 0;
        const r = priceDiscounts({ ...discountInput([...(cNow ? [cNow] : []), ...list], cNow?.code ?? "", items), fee, skip: notForNow });
        return r.freeDelivery ? 0 : fee ?? 1;
      };
      const termsNow = t && (typeof t.fee === "number" || t.fee === null) && t.freeDelivery && typeof t.freeDelivery.min === "number" ? { fee: t.fee, fd: { on: t.freeDelivery.on === true, min: t.freeDelivery.min } } : null;
      const listNow = autosNow ?? autos();
      const feeNow = termsNow ? (termsNow.fee === null ? 0 : deliveryWith(termsNow.fee, listNow)) : null;
      /* the store now confirms the fee itself (none set any more), on a delivery that is not free anyway */
      const askNow = !!termsNow && termsNow.fee === null && deliveryWith(null, listNow) > 0;
      const shipping = feeNow !== null && (Math.abs(feeNow - (feeAsk ? 0 : deliveryWith(DELIVERY_FEE, autos()))) > 0.0005 || askNow !== (feeAsk && deliveryWith(null, autos()) > 0));
      /* the automatic discounts this cart showed that the server found aren't for him (a first-order offer for a customer
         who ordered before...): each named with why, never only "the total changed" */
      const gone: Gone[] = dz.applied.flatMap((a): Gone[] => {
        if (!notForNow.includes(a.id)) return [];
        const d = autos().find((x) => x.id === a.id);
        const why = d?.who === "new" ? "new" : d?.who === "back" ? "back" : d?.oneEach ? "once" : null;
        return why ? [{ name: appliedLabel(a), why }] : [];
      });
      const was = goods && shipping ? { why: "both" as const } : shipping ? { why: "delivery" as const, fee: feeNow ?? 0, ask: askNow } : goods ? { why: "items" as const } : { why: "total" as const };
      setChanged(gone.length ? { ...was, gone } : was);
      setStep("cart");
      return;
    }
    if (j.result === "coupon") {
      /* "Buy it now" (owner, decision #1): only this order goes without the code, told why; the basket keeps its own */
      if (mine === "quick") return dropQuickCode(j.why ?? "unknown");
      setCoupon("");
      setRemoteCoupon(null);
      /* blocked from trying codes: the code is taken off with the coupon box's own words, and the order can be placed without it */
      if (j.why === "slow") {
        setCouponErr(null);
        setCouponFail("slow");
      } else setCouponErr(j.why ?? "unknown");
      setStep("cart");
      return;
    }
    /* the store's choices as they are now (sent with a refused city, delivery or way to pay): the cart offers these */
    const storeNow = takeChoices(j.choices);
    if (j.result === "no-delivery") {
      if (storeNow) setChoicesFix(storeNow);
      /* pickup is still on: the cart now offers only that */
      setSendErr(storeNow?.pickup ? w.optionsChanged : w.noDelivery);
      return;
    }
    if (j.result === "invalid") {
      const f = new Set(j.fields ?? []);
      /* the speed he picked can't be had now (same day past its cut-off, a speed taken off): the server's speeds for his
         city are offered instead, and the settings asked for again so the other cities are right too */
      if (f.has("speed")) {
        const raw = j.choices && typeof j.choices === "object" ? (j.choices as { speeds?: unknown }).speeds : null;
        setSpeedFix({ city: form.city, speeds: takeSpeeds(raw) });
        void refreshPublicSettings(true);
        setSendErr(w.speedChanged);
        document.getElementById("co-speed")?.focus();
        return;
      }
      if (storeNow) {
        setChoicesFix(storeNow);
        if (!storeNow.cities || !(storeNow.cities.en.includes(form.city) || storeNow.cities.ar.includes(form.city))) setForm((x) => ({ ...x, city: "" }));
      }
      /* the phone was asked while he chose email: Diwan turned email-only checkout off since this page read it */
      if (f.has("phone") && contact === "email") {
        setContact("phone");
        void refreshPublicSettings(true);
      }
      const next: typeof errors = {};
      if (f.has("name")) next.name = w.errName;
      if (f.has("phone")) next.phone = w.errMobile;
      if (f.has("email")) next.email = w.errEmail;
      if (f.has("city")) next.city = w.errCity;
      if (f.has("address")) next.address = w.errAddress;
      setErrors(next);
      const first = (["name", "phone", "email", "city", "address"] as const).find((k) => next[k]);
      const choice = storeNow && refusedChoice(f, storeNow.pays.length);
      if (choice) setSendErr(w[choice]);
      else if (f.has("pay")) setSendErr(pays.length ? w.errPay : w.noPay);
      else if (f.has("fulfil")) setSendErr(w.noDelivery);
      else if (f.has("lines")) {
        setChanged(true);
        setStep("cart");
      } else if (!first) setSendErr(w.errCheck);
      /* the first field to fix gets the cursor, with its message under it */
      if (first) document.getElementById(`co-${first}`)?.focus();
      return;
    }
    /* paused since the page opened: the store is read again, so its bar and cart say so from now on */
    if (j.result === "orders-paused") void refreshStore?.();
    /* what really happened, not always "check your connection" */
    setSendErr(
      j.result === "store-busy" ? w.errBusy
      : status === 429 ? w.errSlow
      : j.result === "closed" ? w.errClosed
      : j.result === "orders-paused" ? w.ordersPaused
      : status === 409 && j.result === "too-big" ? w.errTooBig
      : status === 404 ? w.errGone
      : status === 403 ? w.errForbidden
      : status === 413 ? w.errBig
      : status >= 500 ? w.errServer
      : status === 0 && timedOut ? w.errTimeout
      : w.errNet,
    );
  };
  /* the speeds a refusal carried (server/storeOrders.ts StoreChoices), checked: known speeds, a price, a time in both
     languages; standard always first (none sent: standard alone, at the price this page knows) */
  /* (his own courier's options also have their id and the name he wrote) */
  const takeSpeeds = (v: unknown): SpeedOffer[] => {
    const out: SpeedOffer[] = [];
    const bi = (x: unknown, max: number) => {
      const b = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
      return typeof b.en === "string" && typeof b.ar === "string" ? { en: b.en.slice(0, max), ar: b.ar.slice(0, max) } : null;
    };
    for (const x of Array.isArray(v) ? v.slice(0, 12) : []) {
      const o = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
      const time = bi(o.time, 80);
      const key = typeof o.key === "string" && OWN_SPEED_ID.test(o.key) ? o.key : undefined;
      const name = key ? bi(o.name, 60) : null;
      if (!SHIP_LEVELS.includes(o.level as ShipLevel) || typeof o.fee !== "number" || !Number.isFinite(o.fee) || !time || (key && !name)) continue;
      const offer: SpeedOffer = { level: o.level as ShipLevel, fee: o.fee, time, ...(key && name ? { key, name } : {}), ...(o.open === true ? { open: true } : {}) };
      if (!out.some((y) => speedKey(y) === speedKey(offer))) out.push(offer);
    }
    if (out.some((y) => speedKey(y) === "standard")) return out;
    const std: SpeedOffer = ownDelivers ? ownSpeeds({}, offer?.fee ?? null, platform.dukkan_ship.rules)[0] : { level: "standard", fee: roundFils(platform.dukkan_ship.price), time: platform.dukkan_ship.levels.standard.time };
    return [std, ...out];
  };
  /* the store's choices a refusal carried (server/storeOrders.ts), checked: cities as two lists of names or null, the ways to pay known ones only */
  const takeChoices = (v: unknown): { cities: { en: string[]; ar: string[] } | null; pickup: boolean; pays: Payment[] } | null => {
    if (!v || typeof v !== "object") return null;
    const c = v as { cities?: unknown; pickup?: unknown; pays?: unknown };
    const names = (x: unknown) => (Array.isArray(x) ? x.filter((n): n is string => typeof n === "string").slice(0, 100) : []);
    const ci = c.cities && typeof c.cities === "object" ? { en: names((c.cities as { en?: unknown }).en), ar: names((c.cities as { ar?: unknown }).ar) } : null;
    return { cities: ci, pickup: c.pickup === true, pays: savedPays(c.pays) ?? [] };
  };

  /* a side cart that leads to the cart page: no steps, the products to add one at a time, the code by the sums */
  const side = !!onWide && !quick;
  const suggestions = suggestFor(products, lines.map((l) => l.p), page || side ? 8 : 3);
  const rail = useRef<HTMLDivElement>(null);
  const slide = (d: 1 | -1) => rail.current?.scrollBy({ left: d * (lang === "ar" ? -1 : 1) * rail.current.clientWidth, behavior: "smooth" });
  /* the phone's bar under the cart page: the total alone, the rest on a press */
  const [sumsOpen, setSumsOpen] = useState(false);
  const field = (bad?: string) => { const k = skins[look] ?? skins.drawer; return `${k.field} ${bad ? k.fieldBad : k.fieldOk}`; };
  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k as keyof typeof errors]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  /* The merchant's own preview: priced from his saved products and discounts and kept with his orders, never from what is
     on screen (store/previewOrder.ts). No stock is taken before he confirms it. */
  const placePreviewOrder = async (to: CheckoutValue, payNow: Pay | null) => {
    placing.current = true;
    setSending(true);
    /* (as in placeRemote: the answer belongs to the checkout that sent it) */
    const mine = which;
    const run = runs.current[mine];
    const asked = await import("./previewCheckout").then(async (m) => {
      const made = previewIds.current[mine];
      const id = made?.run === run ? made.id : m.tempId();
      previewIds.current[mine] = { run, id };
      const form = {
        ...sent,
        contact,
        fulfil,
        pay: payNow ?? "",
        ...(speed ? { speed: speedKey(speed) } : {}),
        ...(code ? { code } : {}),
        lines: lines.map((l) => {
          const c = colourOfLine(l);
          const image = c?.images?.[0] ?? l.p.image;
          return {
            id: l.p.id,
            qty: l.qty,
            ...(l.size ? { size: l.size } : {}),
            ...(l.colour ? { colour: l.colour } : {}),
            sample: m.sampleOf({ name: l.p.mainName ?? l.p.name, price: priceAt(l.p), ...(image ? { image } : {}), ...(c ? { colour: { id: c.id, ar: c.ar, en: c.en, hex: c.hex } } : {}), cats: l.p.catsSaved ?? categoriesOf(l.p) }),
          };
        }),
      };
      return m.placeInPreview(id, form, total, { madeUp, feeOpen, to, categories: catList ?? [], discounts: couponList(), terms: { cities, delivers: canDeliver, pickup, pays, fulfils, fulfil, speeds, speed, fee: DELIVERY_FEE, feeAsk, covered } });
    }).catch(() => ({ result: "offline" }) as const);
    placing.current = false;
    setSending(false);
    const live = mine === "basket" || (quickNow.current && runs.current.quick === run);
    if (asked.result === "ok") {
      previewIds.current[mine] = undefined;
      const got = asked.data.placed as PlacedPreview;
      const items = got.items.map((it) => ({ ...it, id: it.id ?? 0 }));
      /* (his bell never tells of an order that was not kept) */
      if (!madeUp) void import("../notifications").then((n) => n.pushNotification("orderCreated", { id: String(got.number), name: to.customer, total: amount(got.total) }));
      /* the same thank-you as on the public store (this checkout starts again: its notes go) */
      const placedNow: Placed = {
        nextLater: got.nextLater,
        number: got.number,
        items,
        subtotal: got.subtotal,
        discount: got.discount,
        coupon: got.coupon,
        named: got.names.map((n) => (n === got.coupon ? { code: n, name: "" } : { code: "", name: n })),
        delivery: got.delivery,
        fulfil: got.fulfil ?? to.fulfil,
        feeOpen: got.feeOpen,
        total: got.total,
        speed: fast ? fast.level : null,
        speedName: fast ? speedName(fast, lang) : "",
        speedTime: fast ? fast.time[lang] : "",
        phone: to.phone ? `0${to.phone.slice(4)}` : "",
        email: to.email,
        pay: payNow,
        ships: got.ships,
      };
      if (live) setView(mine, { step: "done", changed: false, lost: [], sendErr: "", placed: placedNow });
      else setView("basket", { step: "done", placed: placedNow });
      setDoneId(got.number);
      settleBasketCode(mine, got.coupon);
      if (mine === "basket") setForm((f) => ({ ...f, note: "" }));
      if (live) {
        const sentLines = lines.map((l) => ({ id: l.p.id, name: l.p.name, qty: l.qty, price: priceAt(l.p), ...(l.size ? { size: l.size } : {}), ...((c) => (c ? { colour: { id: c.id, ar: c.ar, en: c.en, hex: c.hex } } : {}))(colourOfLine(l)) }));
        /* (a sample's line has no number of its own) */
        onCleared(mine, got.items.some((it) => it.id === undefined) ? sentLines : items, sentLines);
      }
      return;
    }
    if (!live) return;
    const why = asked.result === "refused" ? asked.code : undefined;
    const said = asked.result === "refused" ? asked.said : undefined;
    if (why === "lines") {
      const left = Array.isArray(said?.items) ? (said.items as PricedLine[]) : [];
      const fresh = new Map(left.map((it) => [lineId(it), it.qty]));
      const answeredAs = idIn(said?.sizes, left);
      setLost(lostOf(fresh, answeredAs));
      /* (two lines that are one now both match it: never more than each had) */
      lines.forEach((l) => setQty(l.p, Math.min(l.qty, fresh.get(answeredAs(l)) ?? 0), l.size, l.colour));
      setChanged(true);
      setStep("cart");
    } else if (why === "coupon") {
      const refusal = (said?.why ?? "unknown") as CouponRefusal;
      if (mine === "quick") return dropQuickCode(refusal);
      setCoupon("");
      setCouponErr(refusal);
      setStep("cart");
    } else if (why === "delivery") {
      setChanged({ why: "delivery", ask: said?.ask === true, fee: Number(said?.fee) || 0 });
      setStep("cart");
    } else if (asked.result === "changed") {
      setChanged({ why: "total" });
      setStep("cart");
    } else setSendErr(why === "too-big" ? w.errTooBig : why === "invalid" ? w.errCheck : asked.result === "offline" ? w.errNet : w.errSave);
  };

  const place = () => {
    if (placing.current) return;
    /* a press never does nothing: whatever stops the order is said next to the button or under its field */
    setSendErr("");
    if (noDelivery) return setSendErr(w.noDelivery);
    if (!pays.length) return setSendErr(w.noPay);
    /* the terms' message shows together with the missing fields, so one press says everything that is left */
    const mustAgree = !!terms && !agreed;
    if (mustAgree) setSendErr(lang === "ar" ? "حدّد مربع الموافقة على الشروط لإرسال طلبك." : "Tick the box to agree to the terms before placing your order.");
    const checked = checkCheckout({ ...sent, contact, pay, fulfil }, { pickup, delivery: canDeliver, pays, cities, ships, emailOnly: platform.email_checkout.on });
    const bad = new Set<CheckoutField>(checked.ok ? [] : checked.errors);
    const next: typeof errors = {};
    if (bad.has("name")) next.name = w.errName;
    if (bad.has("phone")) next.phone = w.errMobile;
    if (bad.has("email")) next.email = w.errEmail;
    if (bad.has("city")) next.city = w.errCity;
    if (bad.has("address")) next.address = w.errAddress;
    setErrors(next);
    const first = (["name", "phone", "email", "city", "address"] as const).find((k) => next[k]);
    if (first) {
      document.getElementById(`co-${first}`)?.focus();
      return;
    }
    if (mustAgree) return;
    if (!checked.ok) return setSendErr(bad.has("pay") ? w.errPay : bad.has("fulfil") ? w.noDelivery : w.errCheck);
    /* the public store: the server prices it and keeps it for the merchant (its stock is taken once it is confirmed) */
    if (orderTo) return void placeRemote(total);
    return void placePreviewOrder(checked.value, pay);
  };
  useEffect(() => {
    if (step !== "done") placing.current = false;
    if (step === "details") void loadThanks();
  }, [step]);

  const s = skins[look] ?? skins.drawer;
  const luxe = look === "luxe";
  const count = lines.reduce((n, l) => n + l.qty, 0);
  /* nothing left to order (emptied in another tab, its last product gone): said on every step but the thank-you. His
     step and what he typed wait, for a basket that fills again. Not while his order is being sent: its answer comes */
  const nothing = lines.length === 0 && step !== "done" && !(sending && step === "details");
  const progress = freeNow || !freeLeft ? 100 : (afterCoupon / (afterCoupon + freeLeft)) * 100;
  const next = () => {
    if (step !== "cart") return place();
    onWide?.();
    setStep("details");
  };
  /* every way to pay is off (Bastah's settings in Diwan, or none he chose), or no delivery set up and no pickup: no
     order can be placed, and the button shows it */
  /* (or the store's new orders are paused for now: said from the basket on, and the details aren't asked at all) */
  const cantOrder = (ordersPaused || !pays.length || noDelivery) && lines.length > 0 && step !== "done";
  const cantOrderText = ordersPaused ? w.ordersPaused : noDelivery ? w.noDelivery : w.noPay;
  const blocked = cantOrder && (step === "details" || ordersPaused);
  const heading: CSSProperties = { fontFamily: "var(--sf-heading)" };
  /* in place of the checkout's details while orders are paused: nothing to fill in */
  const pausedView = <p role="status" className="py-10 text-center text-base font-semibold">{w.ordersPaused}</p>;

  /* the reward steps (cartRewards): the store's own offers by amount. A discount this basket doesn't get at its amount
     (another one takes its place: getsAt) is not shown, so nothing is promised that the total won't have */
  const rewards = has("cartRewards") && !quick && lines.length > 0
    ? cartRewards(couponList(), platform.discount_features)
        .map((r) => ({ ...r, left: r.gives === "ship" ? (freeNow ? 0 : canDeliver && ships && fulfil === "delivery" && covered ? freeLeft ?? -1 : -1) : dz.applied.some((a) => a.id === r.id) ? 0 : r.min > subtotal && getsAt(discountInput(couponList(), code, lines.map((l) => ({ id: l.p.id, qty: l.qty, price: priceAt(l.p) }))), r.id, roundFils(r.min - subtotal)) ? roundFils(r.min - subtotal) : -1 }))
        .filter((r) => r.left >= 0)
    : [];
  /* free delivery is only promised when the order can be delivered and is not picked up */
  /* (not while a speed his free delivery does not cover is chosen) */
  const freeLine = fd.on && canDeliver && ships && fulfil === "delivery" && covered && lines.length > 0 && (freeNow || !!freeLeft) && (
    <div className={s.free}>
      <p className="flex items-center gap-2">
        {look !== "editorial" && <span aria-hidden className="shrink-0">{truck}</span>}
        <span>{freeNow ? w.gotFree : w.leftForFree.replace("{n}", amount(freeLeft ?? 0))}</span>
      </p>
      <div className={s.track}>
        <div className={s.fill} style={{ width: `${progress}%` }} />
      </div>
    </div>
  );

  /* the stock of a line (its size's for clothing and shoes, its colour's for a product in colours: basketKeys.ts) */
  const qtyControl = (p: StoreProduct, qty: number, size?: string, colour?: string) => (
    <div dir="ltr" className={s.qty}>
      <button type="button" onClick={() => setQty(p, qty - 1, size, colour)} aria-label={w.less} className={s.qtyBtn}>−</button>
      <span className={s.qtyNum}>{qty}</span>
      <button type="button" onClick={() => setQty(p, qty + 1, size, colour)} disabled={qty >= basketMost(lineStock(p, size, colour))} aria-label={w.more} className={`${s.qtyBtn} disabled:opacity-30`}>+</button>
    </div>
  );

  /* The side panel and the floating card remove with a small icon at the corner, the fashion bag and the page with a word */
  const iconRemove = look === "drawer" || look === "pop";
  const item = ({ p, qty, size, colour }: Line) => {
    return (
    <li key={ofLine({ p, qty, size, colour })} className={s.item} style={s.itemStyle}>
      {/* a colour with its own pictures shows its first one */}
      <ProductImage p={picturedIn(p, colour)} className={`shrink-0 ${s.img}`} sizes={PIC_SIZES.small} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          {/* a product's name keeps its own direction, so a long Arabic name in English (or the other way) is cut at its end */}
          <p dir="auto" className={`${s.name} ltr:text-left rtl:text-right`} style={luxe ? heading : undefined}>{p.name}</p>
          {iconRemove && (
            <button type="button" onClick={() => setQty(p, 0, size, colour)} aria-label={`${w.remove}: ${p.name}`} title={w.remove} className={s.remove}>
              {look === "pop" ? cross : trash}
            </button>
          )}
        </div>
        {!(has("cartPick") && moveLine && canPick(p)) && <LineChoice p={p} size={size} colour={colour} lang={lang} />}
        {/* a product on sale shows its old price crossed out beside the price, as on its card and its page */}
        <p data-sf-unit="" className={s.unit} dir="auto">
          <span data-sf-amount="">{itemAmount(priceAt(p))}</span>
          {p.sale !== null && p.price !== null && p.price > priceAt(p) && (
            <s data-sf-amount="" className="ms-2 text-[0.85em] font-normal opacity-60">
              <span className="sr-only">{lang === "ar" ? "بدلًا من" : "was"} </span>
              {itemAmount(p.price)}
            </s>
          )}
        </p>
        {/* all it can take of it: + stops, and it says why */}
        {qty >= basketMost(lineStock(p, size, colour)) && <p role="status" className="mt-0.5 text-xs font-semibold text-amber-600">{mostWords(lineStock(p, size, colour), lang)}</p>}
        {has("cartPick") && moveLine && canPick(p) && <LinePicks p={p} size={size} colour={colour} lang={lang} onPick={(to) => moveLine(p, { size, colour }, to)} />}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pt-2">
          <div className="flex items-center gap-3">
            {qtyControl(p, qty, size, colour)}
            {!iconRemove && <button type="button" onClick={() => setQty(p, 0, size, colour)} className={s.remove}>{page && trash}{w.remove}</button>}
          </div>
          <p className={s.lineTotal} dir="auto">{page && <span data-sf-totalword="">{lang === "ar" ? "المجموع" : "Total"}: </span>}<span data-sf-amount="">{itemAmount(qty * priceAt(p))}</span></p>
        </div>
      </div>
    </li>
    );
  };

  const suggest = suggestions.length > 0 && !hide.includes("suggest") && (
    <div data-sf-cartmore={page ? "page" : side ? "side" : undefined}>
      <div className="flex items-center justify-between gap-3">
        <p className={s.sTitle} style={luxe ? heading : undefined}>{w.suggest}</p>
        {(page || side) && suggestions.length > 1 && (
          /* (the browser turns these two marks around in Arabic by itself) */
          <div data-sf-morearrows="">
            <button type="button" onClick={() => slide(-1)} aria-label={lang === "ar" ? "السابق" : "Previous"}><span aria-hidden>‹</span></button>
            <button type="button" onClick={() => slide(1)} aria-label={lang === "ar" ? "التالي" : "Next"}><span aria-hidden>›</span></button>
          </div>
        )}
      </div>
      <div ref={rail} className={page || side ? "flex" : "grid grid-cols-3 gap-2.5"} data-sf-morerail={page || side ? "" : undefined}>
        {suggestions.map((p) => (
          <div key={p.id} className={s.sCard} style={s.itemStyle}>
            <div className="relative">
              <ProductImage p={p} className={`w-full ${s.sImg}`} sizes={PIC_SIZES.small} />
              {iconRemove && !side && (
                <button type="button" onClick={() => setQty(p, 1)} aria-label={`${w.add}: ${p.name}`} className={s.sPlus}>+</button>
              )}
            </div>
            <p dir="auto" className={`${s.sName} ltr:text-left rtl:text-right`}>{p.name}</p>
            <p className={s.sPrice} dir="auto">{itemAmount(priceOf(p))}</p>
            {(side || !iconRemove) && <button type="button" data-sf-moreadd="" onClick={() => setQty(p, 1)} aria-label={`${w.add}: ${p.name}`} className={s.sAdd}>{page ? <><span aria-hidden>{icons.bag}</span>{lang === "ar" ? "أضف إلى السلة" : "Add to cart"}</> : side ? w.add : <>+ {w.add}</>}</button>}
          </div>
        ))}
      </div>
    </div>
  );

  const howMany = lang === "ar" ? (count === 1 ? "منتج واحد" : count === 2 ? "منتجان" : count <= 10 ? `${count} منتجات` : `${count} منتجًا`) : count === 1 ? "1 item" : `${count} items`;
  const totalLine = <p className={s.totalRow}><span>{feeOpen || wayLater ? w.totalBeforeDelivery : w.total}{page && <span data-sf-howmany=""> ({howMany})</span>}</span><span data-sf-amount="" dir="auto">{amount(wayLater ? roundFils(total - delivery) : total)}</span></p>;
  const sums = (
    <div className={s.sums}>
      <p className="flex justify-between gap-3"><span className="opacity-70">{w.subtotal}</span><span dir="auto">{amount(subtotal)}</span></p>
      {/* the discount, named: the code and the names of the automatic discounts that took something off */}
      {discount > 0 && <p className="flex justify-between gap-3 text-emerald-700"><span>{w.discount} {namesShown(namedOf(dz.applied))}</span><span>{amount(-discount)}</span></p>}
      {/* no way to get the order: no delivery line (never a false "Free"); picked up: it says so */}
      {noDelivery || !ships ? null : wayLater ? (
        <p className="flex justify-between gap-3"><span className="opacity-70">{w.delivery}</span><span className="text-end">{w.wayLater}</span></p>
      ) : fulfil === "pickup" ? (
        <p className="flex justify-between gap-3"><span className="opacity-70">{w.delivery}</span><span>{canDeliver ? w.pickupLine : w.pickupOnly}</span></p>
      ) : feeOpen ? (
        <p className="flex justify-between gap-3"><span className="opacity-70">{w.deliveryFee}</span><span>{w.feeByStore}</span></p>
      ) : (
        <p className="flex justify-between gap-3"><span className="opacity-70">{w.delivery}{fast && <> · <bdi>{speedName(fast, lang)}</bdi></>}</span><span dir="auto">{delivery === 0 ? w.free : <CountUp value={delivery} format={amount} />}</span></p>
      )}
      {shipCodeNote && <p role="status" className="text-xs font-semibold text-amber-700">{shipCodeNote}</p>}
      {totalLine}
    </div>
  );
  const cta = (
    <>
      {/* why the order can't go or was not sent (no way to pay, connection, too many, store closed); with no way to pay
          it is said here from the basket on, so he knows before filling in his details */}
      {terms && step === "details" && (
        <div className="mb-3 flex items-start gap-2 text-sm">
          <input id="co-terms" type="checkbox" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); if (e.target.checked) setSendErr(""); }} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--sf-primary)]" />
          <label htmlFor="co-terms" className="leading-snug">
            {terms.text || (lang === "ar" ? "أوافق على شروط المتجر وسياساته" : "I agree to the store's terms and policies")}
            {(terms.href || terms.onOpen) && (
              <>
                {" "}
                {terms.href ? (
                  <a href={terms.href} target="_blank" rel="noopener" className="font-semibold underline underline-offset-2">{lang === "ar" ? "(اقرأها)" : "(read them)"}<span className="sr-only"> ({w.newTab})</span></a>
                ) : (
                  <button type="button" onClick={terms.onOpen} className="font-semibold underline underline-offset-2">{lang === "ar" ? "(اقرأها)" : "(read them)"}</button>
                )}
              </>
            )}
          </label>
        </div>
      )}
      {(cantOrder || (sendErr && step === "details")) && <p role="alert" className="mb-2 text-center text-xs font-semibold text-rose-600">{cantOrder ? cantOrderText : sendErr}</p>}
      <button type="button" onClick={next} disabled={sending || blocked} aria-disabled={sending || blocked} aria-busy={sending} data-sf-button="" className={`${s.cta} ${blocked ? "disabled:cursor-not-allowed disabled:opacity-40 disabled:saturate-0" : "disabled:cursor-wait disabled:opacity-70"}`} style={s.ctaStyle}>
        <span>{step === "cart" ? checkoutWord || w.checkout : sending ? w.placing : `${w.place} · ${amount(total)}`}</span>
        {sending ? <span aria-hidden className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" /> : <span aria-hidden>{icons.arrow}</span>}
      </button>
      {sending && slowSend && <p role="status" className="mt-2 text-center text-xs opacity-70">{w.stillPlacing}</p>}
      {step === "details" && policies.length > 0 && (
        <p className="mt-2.5 text-center text-xs leading-relaxed opacity-75">
          {w.policies}{" "}
          {policies.map((x, i) => (
            <Fragment key={x.key}>
              {i > 0 && <span aria-hidden> · </span>}
              <PolicyLink link={x} newTab={w.newTab} />
            </Fragment>
          ))}
        </p>
      )}
    </>
  );

  /* A code under its minimum: the minimum and what is left to add (its products only, for an amount off products; what
     is paid after the other discounts, for free delivery: as components/discounts.ts tests them). Its terms are known
     once the code was checked; otherwise the plain words. */
  const minText = (): string => {
    const typed = (coupon || couponText).replace(/\s+/g, "").toUpperCase();
    const c = typed ? (orderTo ? [remoteCoupon, ...couponList()] : couponList()).find((x): x is Coupon => !!x && x.method !== "auto" && x.code.toUpperCase() === typed) : undefined;
    if (!c) return "";
    const t = discountType(c);
    if (t === "bxgy") return "";
    const mine = t === "prod" ? lines.filter((l) => (c.applies === "cats" ? anyCategoryOf(l.p.catsSaved ?? categoriesOf(l.p), c.cats, catList) : !!c.picks?.includes(l.p.id))) : lines;
    /* (free delivery: the amount that gets it with this code, or no amount when none does) */
    const left = t === "ship" && c.minOrder > 0 ? moreForFree(discountInput(orderTo ? [c, ...autos()] : couponList(), typed, lines.map((l) => ({ id: l.p.id, qty: l.qty, price: priceAt(l.p) }))), c.id) : 0;
    if (left) return w.minAmount.replace("{min}", amount(c.minOrder)).replace("{left}", amount(left));
    const spent = t === "prod" ? roundFils(mine.reduce((n, l) => n + l.qty * priceAt(l.p), 0)) : t === "ship" ? c.minOrder : subtotal;
    const pieces = mine.reduce((n, l) => n + l.qty, 0);
    if (c.minOrder > 0 && spent < c.minOrder) return (t === "prod" ? w.minProducts : w.minAmount).replace("{min}", amount(c.minOrder)).replace("{left}", amount(roundFils(c.minOrder - spent)));
    const need = c.minQty ?? 0;
    if (need > 0 && pieces < need) return (t === "prod" ? w.minProductPieces : w.minPieces).replace("{n}", String(need)).replace("{left}", String(need - pieces));
    return "";
  };
  /* A code refused now, or a code taken earlier that no longer fits the basket */
  const why = couponErr ?? (couponFail ? null : cp && !cp.ok ? cp.why : null);
  const couponMsg = couponFail && !couponErr ? (couponFail === "slow" ? w.couponSlow : w.couponFail) : why ? (why === "min" && minText()) || w.refused[why] : "";
  /* the code taken and what it took off this order (owner, decision #35: "you got … off"); a free delivery code that
     waits for the cart (pickup, another city) only says it is added, its note says why */
  const codeOn = (c: Coupon): string => {
    if (dz.waits) return w.couponKept.replace("{code}", c.code);
    const got = dz.applied.find((a) => a.id === c.id);
    const t = (got && got.dtype === "ship" && freeNow ? w.couponGotShip : got && got.amount > 0 ? w.couponGot : w.couponOn).replace("{code}", c.code);
    return got ? t.replace("{amount}", amount(got.amount)) : t;
  };
  /* (none in "Buy it now": one typed there would replace the basket's; the basket's code it carries shows as quickCode) */
  const couponBox = hide.includes("coupon") || quick ? null : (
    <div>
      {cp?.ok ? (
        <div className={`flex items-center justify-between gap-2 px-3 py-2 text-xs font-bold ${s.couponOn}`}>
          <span className="flex items-center gap-1.5">{svg("m5 12 4 4 10-10", 2.4)}{codeOn(cp.coupon)}</span>
          <button type="button" onClick={() => { setCoupon(""); setCouponErr(null); }} className="underline underline-offset-2 opacity-70 hover:opacity-100">{w.remove}</button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); applyCoupon(); }} className="flex gap-2">
          <input
            value={couponText}
            onChange={(e) => { setCouponText(e.target.value.toUpperCase().slice(0, 24)); setCouponErr(null); setCouponFail(false); if (coupon) setCoupon(""); couponAsk.current++; setCouponBusy(false); }}
            aria-label={w.coupon}
            aria-invalid={!!couponMsg}
            placeholder={w.coupon}
            dir="ltr"
            autoComplete="off"
            className={`${field(couponMsg || undefined)} !h-10 min-w-0 flex-1 text-start uppercase placeholder:normal-case`}
          />
          <button type="submit" disabled={!couponText.trim() || couponBusy} aria-busy={couponBusy} className={`h-10 shrink-0 px-4 text-xs font-bold transition disabled:opacity-40 ${s.couponBtn}`}>{w.apply}</button>
        </form>
      )}
      {couponMsg && <p role="alert" className="mt-1.5 text-xs text-rose-600">{couponMsg}</p>}
    </div>
  );

  /* "Buy it now": the basket's code it carries (see `code`), with Remove for this order only; why it takes nothing off
     this product, when so. Its own reasons only, never the basket's coupon box's (couponErr, couponFail). Once the store
     refused it (quickWhy), it shows as taken off this order with the reason, even where the coupon box is switched off
     (the order otherwise looks as if Place did nothing). */
  const quickMsg = quickDrop
    ? quickWhy ? (quickWhy === "slow" ? w.couponSlow : (quickWhy === "min" && minText()) || w.refused[quickWhy]) : ""
    : cp && !cp.ok ? (cp.why === "min" && minText()) || w.refused[cp.why] : "";
  const quickCode = !quick ? null : coupon && !quickDrop && !hide.includes("coupon") ? (
    <div>
      <div className={`flex items-center justify-between gap-2 px-3 py-2 text-xs font-bold ${s.couponOn}`}>
        <span className="flex items-center gap-1.5">{cp?.ok ? <>{svg("m5 12 4 4 10-10", 2.4)}{codeOn(cp.coupon)}</> : <span dir="ltr">{coupon}</span>}</span>
        <button type="button" onClick={() => setQuickDrop(true)} className="underline underline-offset-2 opacity-70 hover:opacity-100">{w.remove}</button>
      </div>
      {quickMsg && <p role="alert" className="mt-1.5 text-xs text-rose-600">{quickMsg}</p>}
    </div>
  ) : quickDrop && quickWhy && coupon ? (
    <div role="alert" className="text-xs">
      <p className="font-semibold">{w.quickCodeOff.split("{code}")[0]}<span dir="ltr" className="font-bold">{coupon}</span>{w.quickCodeOff.split("{code}")[1]}</p>
      {quickMsg && <p className="mt-1 text-rose-600">{quickMsg}</p>}
    </div>
  ) : null;

  /* where the free delivery line stands: over the products (Masar), under the page's name (Nada), else with the sums */
  const freeAt = !page || step !== "cart" ? "side" : rewards.some((r) => r.gives === "ship") ? "none" : fx.includes("masar") ? "main" : fx.includes("nada") ? "title" : "side";
  const noteBox = (has("cartNote") || has("cartNoteFold")) && step === "cart" && !quick && lines.length > 0 && !ordersPaused && (
    <CartNote value={form.note} onChange={(v) => set("note", v)} title={w.note} max={ORDER_LIMITS.note} fold={has("cartNoteFold")} />
  );
  /* the page's name as the theme writes it: "Cart", "Your cart", or with its count ("Shopping bag: 3 items") */
  const cartTitleWord = has("cartClear") ? (lang === "ar" ? "حقيبة التسوق" : "Shopping bag") : has("cartWord") ? (lang === "ar" ? "السلة" : "Cart") : has("cartYours") ? (lang === "ar" ? "سلتك" : "Your cart") : lang === "ar" ? "سلة التسوق" : "Shopping cart";
  const cartView = (
    <div className={s.stack}>
      {(changed || lostShown.length > 0) && (
        <div role="alert" className="rounded-[var(--sf-ri,10px)] bg-amber-500/15 px-3 py-2.5 text-xs font-semibold">
          {changed && <p>{changed.why === "delivery" ? (changed.ask ? w.changedAsk : changed.fee ? w.changedDelivery.replace("{fee}", amount(changed.fee)) : w.changedFree) : changed.why === "both" ? w.changedBoth : changed.why === "total" ? w.changedTotal : w.changed}</p>}
          {/* which product went or was cut, and to how many */}
          {lostShown.length > 0 && <ul className={`${changed ? "mt-1.5 " : ""}list-disc space-y-0.5 ps-4`}>{lostShown.map((l, i) => <li key={i}>{lostWords(l)}</li>)}</ul>}
          {/* which discount was taken off, and why */}
          {!!changed?.gone?.length && <ul className="mt-1.5 list-disc space-y-0.5 ps-4">{changed.gone.map((g, i) => <li key={i}>{(g.why === "new" ? w.goneNew : g.why === "back" ? w.goneBack : w.goneOnce).replace("{name}", g.name)}</li>)}</ul>}
        </div>
      )}
      {!luxe && freeLine && <div data-sf-cartfree="">{freeLine}</div>}
      {rewards.length > 0 && <RewardSteps steps={rewards} lang={lang} amount={amount} />}
      {freeAt === "main" && freeLine && <div data-sf-cartfree="">{freeLine}</div>}
      {/* the column names of a theme's cart table (theme.fx cartTable, globals.css): for the eye only */}
      {page && <div data-sf-carthead="" aria-hidden><span>{lang === "ar" ? "المنتجات" : "Item"}</span><span>{lang === "ar" ? "السعر" : "Price"}</span><span>{lang === "ar" ? "الكمية" : "Quantity"}</span><span>{lang === "ar" ? "المجموع" : "Total"}</span></div>}
      <ul className={s.list}>{lines.map(item)}</ul>
      {has("cartClear") && lines.length > 1 && <button type="button" data-sf-clear="" onClick={() => lines.forEach((l) => setQty(l.p, 0, l.size, l.colour))}>{lang === "ar" ? "إفراغ السلة" : "Clear all"}</button>}
      {!luxe && !side && couponBox}
      {suggest}
    </div>
  );

  /* the note Diwan wrote beside a way to pay. CliQ with no note: a default line, a PLACEHOLDER until merchants can add
     their own CliQ alias (then the checkout shows his alias instead) */
  const cliqOr = (p: Pay) => payNote(platform, storePayKey(p), lang) || (p === "cliq" ? w.cliqDefault : "");
  const choice = (on: boolean) => `min-h-11 px-2 py-2 text-xs font-bold transition ${s.choice} ${on ? s.choiceOn : s.choiceOff}`;
  /* Enter in a field moves on to the next one still empty, and with all filled in places the order (a press of Enter
     never does nothing); the note is a box of its own lines, where Enter starts a new line */
  const enterMoves = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const at = e.target as HTMLElement;
    if (e.key !== "Enter" || e.nativeEvent.isComposing || !(at instanceof HTMLInputElement || at instanceof HTMLSelectElement)) return;
    e.preventDefault();
    const fields = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input[id^='co-'], select[id^='co-']"));
    const after = fields.slice(fields.indexOf(at as HTMLInputElement) + 1);
    const empty = [...after, ...fields].find((f) => f !== at && !f.value.trim());
    if (empty) empty.focus();
    else next();
  };
  /* one of his details: its label (a star when it must be filled), the box, and its message or hint under it */
  const detail = (k: "name" | "phone" | "email", label: string, must: boolean, hint?: string) => (
    <div key={k}>
      <label htmlFor={`co-${k}`} className={s.label}>{label}{must && <> <span className="text-rose-600">*</span></>}</label>
      <input id={`co-${k}`} type={k === "email" ? "email" : k === "phone" ? "tel" : "text"} value={form[k]} maxLength={k === "name" ? ORDER_LIMITS.name : k === "email" ? ORDER_LIMITS.email : 20} onChange={(e) => set(k, e.target.value)} dir={k === "name" ? undefined : "ltr"} autoComplete={k === "phone" ? "tel" : k === "email" ? "email" : "name"} inputMode={k === "phone" ? "tel" : k === "email" ? "email" : undefined} placeholder={k === "phone" ? "07X XXX XXXX" : k === "email" ? "name@example.com" : undefined} aria-required={must} aria-invalid={!!errors[k]} aria-describedby={errors[k] || hint ? `co-${k}-hint` : undefined} className={`${field(errors[k])} ${k === "name" ? "" : "text-start"}`} />
      {errors[k] ? <p id={`co-${k}-hint`} className="mt-1 text-xs text-rose-600">{errors[k]}</p> : hint ? <p id={`co-${k}-hint`} className="mt-1 text-xs opacity-60">{hint}</p> : null}
    </div>
  );
  /* a choice drawn as a card around a real radio (hidden, still reached by Tab and the arrows): the keyboard's focus
     shows as a ring in the store's colour */
  const focusRing = "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--sf-primary)]";
  /* cash is named by how the order reaches him, as on his account and in his emails (components/orderWords.ts) */
  const wayNow = (o: { ships: boolean; fulfil: Fulfil }): NoticeWay => (o.ships ? o.fulfil : "none");
  /* the line under cash, by how the order reaches him (the thank-you's own words when nothing is brought to him) */
  const cashHint = (way: NoticeWay) => (way === "none" ? w.cashNextNone : way === "pickup" ? w.cashNextPickup : w.hintCash);
  const payName = (k: Pay, way: NoticeWay) => payWord(k, way, lang);
  /* what is being bought, a row for each size and colour: "Buy it now" and the luxe look's summary */
  const boughtRows = lines.map(({ p, qty, size, colour }) => (
    <li key={`${p.id}|${size ?? ""}|${colour ?? ""}`} className="flex items-center gap-2.5 text-sm">
      <ProductImage p={picturedIn(p, colour)} className="h-11 w-11 shrink-0 rounded-[var(--sf-ri,8px)]" sizes={PIC_SIZES.small} />
      <span dir="auto" className="min-w-0 flex-1 truncate ltr:text-left rtl:text-right">{p.name}{size ? <span className="opacity-60"> · <bdi>{size}</bdi></span> : null}{((c) => (c ? <span className="opacity-60"> · <bdi>{colourName(c, lang)}</bdi></span> : null))(colourOfLine({ p, colour }))} <span className="opacity-60">× {qty}</span></span>
      <span dir="auto" className="shrink-0 font-semibold">{itemAmount(qty * priceAt(p))}</span>
    </li>
  ));
  const detailsView = (
    <div className={s.form} onKeyDown={enterMoves} style={iconColours}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className={s.formTitle} style={luxe ? heading : undefined}>{w.details}</h3>
        <p className="text-[11px] opacity-60">{w.required.split("*")[0]}<span className="text-rose-600">*</span>{w.required.split("*")[1]}</p>
      </div>
      {/* "Buy it now": what is being bought (the luxe look lists it in its summary), and that the basket stays */}
      {quick && (
        <div className="space-y-2 border-b border-sf-text/10 pb-3">
          {!luxe && (
            <ul className="space-y-2">
              {boughtRows}
            </ul>
          )}
          <p className="text-xs opacity-60">{w.quickKept}</p>
          {quickCode}
        </div>
      )}
      <div className={luxe ? "grid gap-3 sm:grid-cols-2" : "space-y-3"}>
        {detail("name", w.name, true)}
      </div>
      {/* the ways the store offers: delivery and pickup, or pickup alone when he has no delivery choice yet */}
      {pickup && ships && (
        <div role="radiogroup" aria-label={w.fulfil}>
          <p className={s.label}>{w.fulfil}</p>
          <div className={`grid gap-2 ${fulfils.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
            {fulfils.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={fulfil === k} onClick={() => { setFulfil(k); setErrors((e) => ({ ...e, city: undefined, address: undefined, phone: undefined, email: undefined })); }} className={choice(fulfil === k)}>
                {k === "delivery" ? w.fulfilDelivery : w.fulfilPickup}
              </button>
            ))}
          </div>
          {fulfil === "pickup" && <p className="mt-2 text-xs opacity-70">{w.pickupNote}</p>}
        </div>
      )}
      {/* how the store reaches him (owner, 15 Dec 2026): his phone or his email, the one he picks; a delivered order (or
          every order while Diwan has email-only checkout off) asks the phone, with the email optional under it. The same
          rule on the server: safeOrder checkCheckout */}
      <div className="space-y-3">
        {!phoneMust && (
          <fieldset>
            <legend className={s.label}>{w.contactBy}</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["phone", "email"] as const).map((k) => (
                <label key={k} className={`${choice(contact === k)} flex cursor-pointer items-center justify-center gap-2 ${focusRing}`}>
                  <input type="radio" name="co-contact" value={k} checked={contact === k} onChange={() => { setContact(k); setErrors((e) => ({ ...e, phone: undefined, email: undefined })); }} className="sr-only" />
                  {k === "phone" ? phoneGlyph : mailGlyph}
                  {w[k]}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className={luxe && phoneMust ? "grid gap-3 sm:grid-cols-2" : "space-y-3"}>
          {contact === "phone" && detail("phone", w.phone, true, phoneMust && ships && fulfil === "delivery" && platform.email_checkout.on ? w.phoneWhy : undefined)}
          {/* (the line that the store uses it to reach him is gone: owner, 15 Dec 2026) */}
          {phoneMust
            ? detail("email", w.emailOptional, false, orderTo ? w.cartHint : undefined)
            : contact === "email" && detail("email", w.email, true, orderTo ? w.cartHint : undefined)}
        </div>
      </div>
      {fulfil === "delivery" && ships && !noDelivery && (
        <div className={luxe ? "grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "space-y-3"}>
          <div>
            <label htmlFor="co-city" className={s.label}>{w.city} <span className="text-rose-600">*</span></label>
            <select id="co-city" value={pickedIn(form.city, cities, lang)} onChange={(e) => set("city", e.target.value)} aria-invalid={!!errors.city} className={field(errors.city)}>
              {/* a prompt, not a city: it can't be picked again once a city is chosen */}
              <option value="" disabled>{w.chooseCity}</option>
              {cities[lang].map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
            {errors.city && <p className="mt-1 text-xs text-rose-600">{errors.city}</p>}
          </div>
          <div>
            <label htmlFor="co-address" className={s.label}>{w.address} <span className="text-rose-600">*</span></label>
            <input id="co-address" value={form.address} maxLength={ORDER_LIMITS.address} onChange={(e) => set("address", e.target.value)} aria-invalid={!!errors.address} className={field(errors.address)} />
            {errors.address && <p className="mt-1 text-xs text-rose-600">{errors.address}</p>}
          </div>
        </div>
      )}
      {/* his note for the courier (owner, 16 Dec 2026: «ملاحظات التوصيل»): only when the order is delivered, apart from
          his note to the store below; checked again by the server (safeOrder checkCheckout) */}
      {fulfil === "delivery" && ships && !noDelivery && (
        <div>
          <label htmlFor="co-delivery-note" className={s.label}>{w.deliveryNote}</label>
          <textarea id="co-delivery-note" value={form.deliveryNote} onChange={(e) => set("deliveryNote", e.target.value)} rows={2} maxLength={ORDER_LIMITS.deliveryNote} placeholder={w.deliveryNotePh} className={`${field()} h-auto resize-none py-2`} />
        </div>
      )}
      {/* Bastah Ship's speeds for his city, once it has more than one: radio cards «عادي · 3.000 د.أ · خلال 2 إلى 3 أيام عمل»
          with a highlight that slides to the one picked (components/ShipSpeed.tsx), in the store's colours */}
      {speeds.length > 1 && (
        <div>
          <p className={s.label}>{w.speed}</p>
          <SpeedChoice
            id="co-speed"
            store
            options={speeds}
            value={speed ? speedKey(speed) : "standard"}
            onChange={setSpeedPicked}
            lang={lang}
            label={w.speed}
            /* free when his offer or a coupon covers that speed (the speeds he chose for it); else its price */
            /* (his own courier's standard with no fee set: the store confirms it, never "Free") */
            price={(x) => (freeFor(x) ? w.free : x.open ? w.feeByStore : x.fee === 0 ? w.free : amount(x.fee))}
          />
          {freeSome && <p className="mt-2 text-xs opacity-70">{w.freeCovers.replace("{list}", speeds.filter((o) => freeCovers(freeOn, o)).map((o) => speedName(o, lang)).join(lang === "ar" ? " و" : " and "))}</p>}
        </div>
      )}
      {/* same day runs in his city but its last order time has passed: it is back tomorrow */}
      {bastahDelivers && cityOk && sameDayPast(platform.dukkan_ship, form.city, rightTime(now)) && (
        <p className="text-xs opacity-70">{w.sameLate.replace("{hour}", hourWords(platform.dukkan_ship.levels.sameDay.cutoff, lang))}</p>
      )}
      {speedGone && <p role="status" className="text-xs font-semibold text-amber-700">{w.speedGone.replace("{name}", seenSpeeds.current[speedPicked] ? speedName(seenSpeeds.current[speedPicked], lang) : "")}</p>}
      <div>
        <label htmlFor="co-note" className={s.label}>{w.note}</label>
        <textarea id="co-note" value={form.note} onChange={(e) => set("note", e.target.value)} rows={2} maxLength={ORDER_LIMITS.note} className={`${field()} h-auto resize-none py-2`} />
      </div>
      {/* the ways to pay (owner, 15 Dec 2026): a soft card per way, a real radio (hidden, reached by Tab and the arrows)
          drawn on the start side with the way's mark and its name once (CliQ and card: the logo, which says it) and a one-line
          hint under it. The one picked: the store's colour on its border, a light tint of it and its radio; the others
          muted. One way alone still shows as its card, picked (components/PaymentMethodIcon.tsx, the merchant's marks) */}
      <fieldset>
        <legend className={s.label}>{w.pay}</legend>
        {/* no way to pay: said once, above the order button (cantOrder) */}
        <div className="grid gap-2">
          {pays.map((k) => {
            const on = pay === k;
            return (
              <label key={k} className={`flex min-h-[60px] cursor-pointer items-center gap-3 rounded-[var(--sf-ri,14px)] border px-3.5 py-3 transition-colors ${on ? "border-[var(--sf-primary)] bg-[color-mix(in_srgb,var(--sf-primary)_7%,transparent)]" : "border-sf-text/15 hover:border-sf-text/30"} ${focusRing}`}>
                <input type="radio" name="co-pay" value={k} checked={on} onChange={() => setPay(k)} className="sr-only" />
                <span aria-hidden className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.5px] transition-colors ${on ? "border-[var(--sf-primary)]" : "border-sf-text/30"}`}>
                  <span className={`h-2 w-2 rounded-full bg-[var(--sf-primary)] transition-transform ${on ? "scale-100" : "scale-0"}`} />
                </span>
                <PaymentMethodIcon method={k === "cash" ? "cod" : k} size={24} className={on ? "" : "opacity-80"} />
                <span className={`min-w-0 flex-1 text-start ${on ? "" : "opacity-75"}`}>
                  {hasPayLogo(k) ? <span className="sr-only">{payName(k, wayNow({ ships, fulfil }))}</span> : <span className="block text-sm font-bold leading-snug">{payName(k, wayNow({ ships, fulfil }))}</span>}
                  <span className={`block text-xs leading-snug opacity-70 ${hasPayLogo(k) ? "" : "mt-0.5"}`}>{k === "cliq" ? w.hintCliq : k === "cash" ? cashHint(wayNow({ ships, fulfil })) : w.hintCard}</span>
                </span>
              </label>
            );
          })}
          {/* card, while it isn't a way to pay here: greyed out after the others, its radio off and never picked */}
          {!pays.includes("card") && pays.length > 0 && (
            <label aria-disabled="true" className="flex min-h-[60px] cursor-not-allowed items-center gap-3 rounded-[var(--sf-ri,14px)] border border-dashed border-sf-text/15 px-3.5 py-3 opacity-50">
              <input type="radio" name="co-pay" value="card" disabled className="sr-only" />
              <span aria-hidden className="h-[18px] w-[18px] shrink-0 rounded-full border-[1.5px] border-sf-text/30" />
              <PaymentMethodIcon method="card" size={24} />
              <span className="min-w-0 flex-1 text-start text-sm font-bold leading-snug">{w.cardSoon}</span>
            </label>
          )}
        </div>
        {/* Diwan's note beside the way picked (CliQ with none: the default line) */}
        {pay && cliqOr(pay) && <p dir="auto" className="mt-2 text-xs opacity-70">{cliqOr(pay)}</p>}
        {/* no payment is taken yet: only a card says so (cash and CliQ have nothing to charge online); no "test order" wording reaches the customer */}
        {pay === "card" && <p className="mt-2 text-xs opacity-70">{w.cardNote}</p>}
      </fieldset>
    </div>
  );

  const centered = (icon: ReactNode, title: string, text: string, button: string, extra?: string) => (
    <div className="grid place-items-center py-10 text-center">
      <div className="max-w-xs">
        <span className={s.badge} style={s.badgeStyle}>{icon}</span>
        <h3 className={s.stateTitle} style={heading}>{title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed opacity-70">{text}</p>
        {extra && <p dir="auto" className="mt-1 text-xs font-semibold opacity-70">{extra}</p>}
        <button type="button" onClick={onClose} data-sf-button="" className={`${s.cta} mx-auto mt-5 !w-auto px-7`} style={s.ctaStyle}>{button}</button>
      </div>
    </div>
  );
  /* the way he pays and what happens next with it: CliQ's line from Diwan (or the default), cash when it reaches him
     or when he collects it, a card that nothing was charged */
  const payNext = (p: Pay, how: NoticeWay) => (p === "cash" ? payNote(platform, storePayKey(p), lang) || (how === "pickup" ? w.cashNextPickup : how === "none" ? w.cashNextNone : w.cashNext) : p === "card" ? payNote(platform, storePayKey(p), lang) || w.cardNext : payNote(platform, storePayKey(p), lang) || CLIQ_SENT[lang]);
  /* The thank-you (owner, 15 Dec 2026: rebuilt in the redesign's language, the public store and the merchant's preview
     alike): a tick that draws itself, the order number as a chip that copies, how the store will reach him, the way he
     pays with its next step, and the order under one summary, with a button back to the store in its own style */
  /* the designer's thank-you page: a sample order made of the lines shown (never sent anywhere) */
  /* the designer's sample thank-you: the order the cart preview shows (its discount, delivery and total), placed */
  /* (it says a code comes on delivery while a next-order coupon runs: components/discounts.ts runningNextCoupon, the server's rule) */
  const placedNow = placed ?? (contained && showStep === "done" ? { nextLater: runningNextCoupon(storeCoupons(), platform.discount_features) !== null, number: 1024, items: lines.map((l) => ({ id: l.p.id, name: l.p.name, qty: l.qty, price: priceAt(l.p) }) as PricedLine), subtotal, discount, coupon: null, named: namedOf(dz.applied), delivery, fulfil, feeOpen, total, speed: fast ? fast.level : (null as ShipLevel | null), speedName: fast ? speedName(fast, lang) : "", speedTime: fast ? fast.time[lang] : "", phone: "0790000000", email: "", pay: "cash" as Pay, ships: ships && !noDelivery } : null);
  const returnsPolicy = policies.find((x) => x.key === "returns");
  const doneView = placedNow ? (
    <div className="py-6" style={iconColours}>
      <div className="text-center">
        <SuccessMark />
        <h3 className={s.stateTitle} style={heading}>{doneWords?.title || w.placedTitle}</h3>
        <OrderChip number={placedNow.number} words={w} />
        {placedNow.nextLater && <p className={`mx-auto mt-3 max-w-xs px-3 py-2 text-xs font-bold ${s.couponOn}`}>{w.nextLater}</p>}
        {/* the merchant's own words for his customers (the designer's thank-you page) */}
        {doneWords?.text && <p dir="auto" className="mx-auto mt-3 max-w-sm whitespace-pre-line text-sm leading-relaxed opacity-80 [overflow-wrap:anywhere]">{doneWords.text}</p>}
      </div>
      <div className="mt-5 space-y-2.5">
        {/* how the store will reach him: the phone and/or the email he gave */}
        {(placedNow.phone || placedNow.email) && (
          <div className="rounded-[var(--sf-ri,12px)] border border-sf-text/10 p-3 text-start">
            <p className="text-xs opacity-60">{w.placedContact}</p>
            {placedNow.phone && <p className="mt-1.5 flex items-center gap-2 text-sm font-bold">{phoneGlyph}<bdi dir="ltr">{placedNow.phone}</bdi></p>}
            {placedNow.email && <p className="mt-1.5 flex min-w-0 items-center gap-2 text-sm font-bold">{mailGlyph}<bdi dir="ltr" className="min-w-0 truncate">{placedNow.email}</bdi></p>}
          </div>
        )}
        {/* the way he pays, its mark, and its next step */}
        {placedNow.pay && (
          <div className="flex items-start gap-3 rounded-[var(--sf-ri,12px)] bg-sf-primary/[0.08] p-3 text-start">
            <PaymentMethodIcon method={placedNow.pay === "cash" ? "cod" : placedNow.pay} size={24} className="mt-0.5" />
            <div className="min-w-0">
              {/* the name once (CliQ and card: the logo says it, so only a screen reader hears it) */}
              {hasPayLogo(placedNow.pay) ? <p className="sr-only">{w.pay}: {payName(placedNow.pay, wayNow(placedNow))}</p> : <p className="text-sm font-bold">{payName(placedNow.pay, wayNow(placedNow))}</p>}
              {payNext(placedNow.pay, wayNow(placedNow)) && <p dir="auto" className="mt-0.5 text-xs leading-relaxed opacity-75">{payNext(placedNow.pay, wayNow(placedNow))}</p>}
            </div>
          </div>
        )}
        {/* the order under one summary: its products, then every amount down to the total */}
        <div className="rounded-[var(--sf-ri,12px)] bg-sf-text/[0.04] p-4 text-start">
          <p className="text-sm font-bold">{w.summary}</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {placedNow.items.map((it) => (
              <li key={lineId(it)} className="flex justify-between gap-3">
                <span className="min-w-0">
                  <bdi>{lineName(it, lang)}</bdi>
                  {it.colour && (
                    <span className="opacity-70"> - <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full align-middle ring-1 ring-inset ring-black/20" style={{ background: it.colour.hex }} /> <bdi>{colourName(it.colour, lang)}</bdi></span>
                  )}
                  {it.size && <span className="opacity-60"> - <bdi>{it.size}</bdi></span>} <span dir="ltr" className="opacity-60">×{it.qty}</span>
                </span>
                <span dir="auto" className="shrink-0">{itemAmount(it.qty * it.price)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 space-y-1.5 border-t border-sf-text/10 pt-3 text-sm">
            <p className="flex justify-between gap-3"><span className="opacity-70">{w.subtotal}</span><span dir="auto">{amount(placedNow.subtotal)}</span></p>
            {placedNow.discount > 0 && (
              <p className="flex justify-between gap-3 text-emerald-700"><span>{w.discount} {namesShown(placedNow.named)}</span><span>{amount(-placedNow.discount)}</span></p>
            )}
            {placedNow.fulfil === "delivery" && placedNow.ships && (placedNow.feeOpen ? (
              <p className="flex justify-between gap-3"><span className="opacity-70">{w.deliveryFee}</span><span>{w.feeByStore}</span></p>
            ) : (
              <p className="flex justify-between gap-3"><span className="opacity-70">{w.delivery}{placedNow.speed && placedNow.speed !== "standard" && <> · <bdi>{placedNow.speedName}</bdi></>}</span><span dir="auto">{placedNow.delivery === 0 ? w.free : amount(placedNow.delivery)}</span></p>
            ))}
            {placedNow.fulfil === "pickup" && placedNow.ships && <p className="flex justify-between gap-3"><span className="opacity-70">{w.delivery}</span><span>{w.pickupLine}</span></p>}
            {/* the speed it goes at and how long it takes */}
            {placedNow.fulfil === "delivery" && placedNow.ships && placedNow.speed && placedNow.speed !== "standard" && (
              <p className="flex items-center gap-1.5 text-xs font-semibold opacity-80"><SpeedArt level={placedNow.speed} width={30} store /><span><bdi>{placedNow.speedName}</bdi>{placedNow.speedTime && <> · <bdi>{placedNow.speedTime}</bdi></>}</span></p>
            )}
          </div>
          <p className="mt-3 flex justify-between gap-3 border-t border-sf-text/10 pt-3 text-sm font-bold"><span>{placedNow.feeOpen ? w.totalBeforeDelivery : w.total}</span><span dir="auto">{amount(placedNow.total)}</span></p>
        </div>
      </div>
      {returnsPolicy && (
        <p className="mt-4 text-center text-xs leading-relaxed opacity-80">
          {w.returnsAsk} <PolicyLink link={returnsPolicy} newTab={w.newTab} />
        </p>
      )}
      <button type="button" onClick={onClose} data-sf-button="" className={`${s.cta} mt-5`} style={s.ctaStyle}>{w.done}</button>
    </div>
  ) : centered(check, doneWords?.title || w.doneTitle, w.doneText.replace("{id}", String(doneId)), w.done, pay === "cliq" ? payNext("cliq", "delivery") : undefined);
  const emptyView = centered(icons.bag, w.empty, w.emptyHint, w.keepShopping);
  /* every product he had sold out (or went) while he shopped, or since he left the page: said, never just "empty" */
  const soldOutView = (
    <div className="grid place-items-center py-10 text-center">
      <div className="max-w-xs">
        <span className={s.badge} style={s.badgeStyle}>{icons.bag}</span>
        <h3 className={s.stateTitle} style={heading}>{w.soldOutTitle}</h3>
        <p role="alert" className="mt-1.5 text-sm leading-relaxed opacity-70">{w.soldOutAll}</p>
        <ul className="mt-2 space-y-0.5 text-xs font-semibold opacity-70">{lostShown.map((l, i) => <li key={i}>{lostWords(l)}</li>)}</ul>
        <button type="button" onClick={onClose} data-sf-button="" className={`${s.cta} mx-auto mt-5 !w-auto px-7`} style={s.ctaStyle}>{w.keepShopping}</button>
      </div>
    </div>
  );

  const title = (
    <h2 className={s.title} style={heading}>
      {step === "done" ? w.headPlaced : quick ? buyNowWord.trim() || w.quickTitle : w.title}
      {step === "cart" && count > 0 && <span className={s.count} style={s.countStyle}>{count}</span>}
    </h2>
  );
  /* "Buy it now" has no basket step to go back to: its title stays */
  const back = quick ? title : (
    <button type="button" onClick={() => setStep("cart")} className={s.back}>
      <span className="rotate-180">{icons.arrow}</span>
      {w.back}
    </button>
  );
  const closeBtn = (
    <button type="button" onClick={onClose} aria-label={w.close} className={s.close}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
  );
  /* the side panel shows where he is: the basket, then his details */
  const steps = look === "drawer" && !side && step !== "done" && lines.length > 0 && !quick && (
    <div className="flex gap-1.5 px-4 pb-3 text-[11px] font-bold">
      {(["cart", "details"] as const).map((k, i) => (
        <div key={k} className="flex-1">
          <div className={`h-1 rounded-full ${i === 0 || step === "details" ? "bg-[var(--sf-primary)]" : "bg-sf-text/10"}`} />
          <p className={`mt-1 ${i === 0 || step === "details" ? "" : "opacity-50"}`}>{i + 1}. {k === "cart" ? w.stepCart : w.stepDetails}</p>
        </div>
      ))}
    </div>
  );

  /* the cart as a page under the store's header (config cart.page): where he is, and the way back to the shop */
  const crumbs = page && (
    <nav data-sf-cartcrumbs="" data-step={step} aria-label={lang === "ar" ? "مكانك" : "You are here"}>
      <h2 data-sf-carttitle="" style={heading}>{quick ? buyNowWord.trim() || w.quickTitle : cartTitleWord}{count > 0 && (has("cartClear") ? <span data-sf-pagecount="">: {howMany}</span> : <span data-sf-pagecount=""> ({count})</span>)}</h2>
      {/* a theme whose cart page offers it beside the title (globals.css) */}
      {step === "cart" && !quick && <button type="button" data-sf-goon="" onClick={onClose}>{lang === "ar" ? "متابعة التسوق" : "Continue shopping"}</button>}
      <p>
        <button type="button" onClick={onClose}>{lang === "ar" ? "الرئيسية" : "Home"}</button>
        <span aria-hidden>›</span>
        {quick ? <span aria-current="page">{step === "done" ? w.headPlaced : buyNowWord.trim() || w.quickTitle}</span> : step === "details" ? <button type="button" onClick={() => setStep("cart")}>{lang === "ar" ? "سلة التسوق" : "Shopping cart"}</button> : <span aria-current="page">{step === "done" ? w.headPlaced : lang === "ar" ? "سلة التسوق" : "Shopping cart"}</span>}
        {step === "details" && !quick && <><span aria-hidden>›</span><span aria-current="page">{w.stepDetails}</span></>}
      </p>
      {freeAt === "title" && freeLine && <div data-sf-cartfree="">{freeLine}</div>}
    </nav>
  );

  return (
    /* closed, it is not there at all (nothing to see or reach, no shadow at the page's edge) once it has slid away; opening
       shows it at once, so it can take the keyboard */
    <div data-sf-cartwrap={page ? "page" : undefined} className={`${contained ? "absolute" : "fixed"} inset-0 z-[60] ${open ? "" : "pointer-events-none invisible transition-[visibility] duration-300 motion-reduce:transition-none"}`} aria-hidden={!open} onClick={contained ? (e) => e.stopPropagation() : undefined}>
      {/* the page dims behind the basket; a click on it closes it */}
      <div onClick={onClose} className={`absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none ${s.dim} ${open ? "opacity-100" : "opacity-0"}`} />
      <div
        ref={panel}
        data-sf-cartbox=""
        role="dialog"
        aria-modal={page ? undefined : true}
        aria-label={step === "done" ? w.headPlaced : quick ? buyNowWord.trim() || w.quickTitle : w.title}
        tabIndex={-1}
        /* on a computer everything in it is drawn a little smaller, as at 90% (owner, 15 Dec 2026: "zoom out a bit"), only
           here, never the page; on a phone it stays as it is, so its taps and words keep their size */
        className={`absolute flex flex-col bg-[var(--sf-bg)] text-[var(--sf-text)] outline-none transition duration-300 ease-out motion-reduce:transition-none md:[zoom:0.9] ${s.shell} ${open ? s.shown : s.hidden}`}
        style={s.shellStyle}
      >
        {guard("last")}
        {page ? null : luxe ? (
          <div className={s.head}>
            <div>{step === "details" && !nothing && back}</div>
            <div className="text-center">
              {title}
              <span aria-hidden className="mx-auto mt-1.5 flex items-center justify-center gap-2 text-[var(--sf-accent)]">
                <span className="h-px w-8 bg-current opacity-50" />
                <span className="h-1.5 w-1.5 rotate-45 bg-current" />
                <span className="h-px w-8 bg-current opacity-50" />
              </span>
            </div>
            <div className="flex justify-end">{closeBtn}</div>
          </div>
        ) : (
          <div className={s.head}>
            {step === "details" && !nothing ? back : title}
            {closeBtn}
          </div>
        )}
        {steps}

        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
          {crumbs}
          <div className={s.body}>
          {step === "done" ? (
            doneView
          ) : nothing ? (
            /* ("Buy it now" holds one product: it can only have gone, his cart is not what is empty) */
            lostShown.length || quick ? soldOutView : emptyView
          ) : luxe ? (
            <div data-sf-cartgrid={step} data-title={page ? (step === "details" ? w.stepDetails : lang === "ar" ? "السلة" : "Cart") : undefined} className="mx-auto grid max-w-5xl gap-6 md:grid-cols-[minmax(0,1fr)_330px] md:gap-10">
              <div data-sf-cartmain="">{step === "details" ? (ordersPaused ? pausedView : detailsView) : cartView}</div>
              {/* the summary stays beside the products (under them on a phone) */}
              {(wideCart || step === "details" || (freeAt === "side" && !!freeLine) || !!couponBox || !!noteBox) && (
              <aside data-sf-cartside="" className="self-start rounded-[var(--sf-r2,16px)] border border-[color-mix(in_srgb,var(--sf-accent)_28%,transparent)] bg-sf-text/[0.03] p-5 md:sticky md:top-0">
                <h3 className="text-lg" style={heading}>{w.summary}</h3>
                {step === "details" && (
                  <ul className="mt-3 space-y-2 border-b border-sf-text/10 pb-3">
                    {boughtRows}
                  </ul>
                )}
                {freeAt === "side" && freeLine && <div data-sf-cartfree="" className="mt-3">{freeLine}</div>}
                {noteBox}
                {couponBox && <div data-sf-cartcode="" className="mt-3">{page && <p>{lang === "ar" ? "لديك كود خصم؟" : "Have a discount code?"}</p>}{couponBox}</div>}
                {wideCart && (
                  <div data-sf-cartsums="">
                    {page && <h3 style={heading}>{w.summary}</h3>}
                    <div className="mt-3">{sums}</div>
                    <div className="mt-4">{cta}</div>
                  </div>
                )}
              </aside>
              )}
            </div>
          ) : step === "details" ? (
            ordersPaused ? pausedView : detailsView
          ) : (
            cartView
          )}
          </div>
          {/* the sums and the next step follow the products (no empty gap), and stay in view when the list is long */}
          {(!luxe || !wideCart) && step !== "done" && lines.length > 0 && (
            <div className={`sticky bottom-0 bg-[var(--sf-bg)] ${s.foot}`}>
              {side && step === "cart" && couponBox && <div data-sf-sidecode="">{couponBox}</div>}
              {page && step === "cart" ? (
                <>
                  {sumsOpen && sums}
                  <button type="button" data-sf-sumsopen="" aria-expanded={sumsOpen} aria-label={w.summary} onClick={() => setSumsOpen((x) => !x)}>{sumsOpen ? <span>{w.summary}</span> : totalLine}<span aria-hidden className={sumsOpen ? "" : "rotate-180"}>{chevron}</span></button>
                </>
              ) : sums}
              {side && step === "cart" ? (
                <div data-sf-sidebtns="">
                  <button type="button" data-sf-viewcart="" onClick={onWide}>{lang === "ar" ? "عرض السلة" : "View cart"}</button>
                  <div>{cta}</div>
                  {/* shown by a theme with three buttons here (globals.css) */}
                  <button type="button" data-sf-sidegoon="" onClick={onClose}>{lang === "ar" ? "متابعة التسوق" : "Continue shopping"}</button>
                </div>
              ) : cta}
            </div>
          )}
        </div>
        {guard("first")}
      </div>
    </div>
  );
}

/* The checkout's icons follow the store, not the dashboard: their outline is the text's colour (so they show on light and
   dark stores alike) and their one pale shape the store's own colour (the two-tone icon rule) */
const iconColours = { "--icon-line": "currentColor", "--icon-tint": "color-mix(in srgb, var(--sf-primary) 28%, transparent)" } as CSSProperties;
const phoneGlyph = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" fill="var(--icon-tint)" stroke="none" />
    <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
    <path d="M10.5 18.5h3" />
  </svg>
);
const mailGlyph = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" fill="var(--icon-tint)" stroke="none" />
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
    <path d="m3.5 7 8.5 6 8.5-6" />
  </svg>
);

/* What moves on the thank-you page (ThanksMotion.tsx) comes with a big animation library, so it is loaded as the checkout
   opens and is here by the time the order is placed. null: on its way; "still": it could not be loaded, so nothing moves */
let thanks: typeof import("./ThanksMotion") | "still" | null = null;
const loadThanks = () => import("./ThanksMotion").then((m) => (thanks = m), () => (thanks = "still" as const));
function useThanks() {
  const [now, setNow] = useState(thanks);
  useEffect(() => {
    if (!now) void loadThanks().then(setNow);
  }, [now]);
  return now;
}
function SuccessMark() {
  const moving = useThanks();
  if (!moving) return <span aria-hidden className="mx-auto block h-20 w-20" />;
  if (moving !== "still") return <moving.SuccessMark />;
  return (
    <span aria-hidden className="relative mx-auto grid h-20 w-20 place-items-center">
      <span className="absolute inset-0 rounded-full bg-sf-primary/15" />
      <span className="relative grid h-14 w-14 place-items-center rounded-full" style={{ background: "var(--sf-primary)", color: "var(--sf-on)" }}>{check}</span>
    </span>
  );
}

/* The order number as a chip: pressed (or Enter / Space), it copies the number, its glyph turns into a tick for a
   moment and a screen reader hears that it was copied (components/CopyButton.tsx, the row-as-button pieces) */
function OrderChip({ number, words }: { number: number; words: { orderNo: string; copyNo: string; copied: string; notCopied: string } }) {
  const { state, pulse, copy } = useCopyFeedback();
  const moving = useThanks();
  const Glyph = moving && moving !== "still" ? moving.CopyGlyph : StillGlyph;
  return (
    <>
      <button type="button" onClick={() => void copy(String(number))} aria-label={`${words.copyNo} ${number}`} className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full border border-sf-text/15 bg-sf-text/[0.04] py-1.5 pe-2.5 ps-3.5 text-sm font-bold transition hover:bg-sf-text/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-primary)]">
        <span className="font-semibold opacity-70">{words.orderNo}</span>
        <bdi dir="ltr">#{number}</bdi>
        <Glyph state={state} pulse={pulse} size={18} className="![--icon-line:currentColor] ![--icon-tint:color-mix(in_srgb,var(--sf-primary)_28%,transparent)]" />
      </button>
      <CopyStatus state={state} copied={words.copied} failed={words.notCopied} />
    </>
  );
}

const svg = (d: string, w = 2) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);
const trash = svg("M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3");

const chevron = svg("m6 9 6 6 6-6");
const cross = svg("M7 7l10 10M17 7 7 17", 2.6);
const truck = svg("M3 6h11v10H3zM14 9h4l3 3v4h-7M7.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z");
const check = <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 4 4 10-10" /></svg>;
