import { cleanLines } from "./safe";

/* A store's automatic reminders of abandoned carts (owner, 16 Dec 2026: «تذكيرات تلقائية», not one button that sends to
   all, so it limits spam; he chooses the time and what to include, and sees the email). Plain TypeScript with no browser
   or server APIs: the merchant's page (components/CartAutoReminders.tsx) and the server (server/storeCarts.ts) use the
   same choices, starting values and cleaning.

   - on: off for a new store; he turns them on himself. Only carts left after he turned them on get reminders, so
     switching on never sends to a pile of old carts at once.
   - first: the first reminder, this many hours after the customer last touched his cart (FIRST_HOURS).
   - second, third: each this many hours after the reminder before it (LATER_HOURS; 0: none). Never more steps than
     Diwan's most reminders a cart (cart_reminders.max), and never closer than Diwan's least gap (gapHours): a step
     saved before Diwan lowered the most or raised the gap is fitted to them (fitCartAuto), on his page and when he saves.
   - items: the cart's products with their pictures and prices in the email.
   - message: his short message on top of the email, in Arabic and in English (`text`); the customer gets the one in the
     language he shopped in (an email is never in two languages), none when that box is empty.
   - coupon: one of his discount codes (its id), shown in the email; only a code that is on, inside its dates and not
     used up can be picked, and one that stops being so is left out of the email.
   The «أكمل طلبك» button back to the cart is always there. */

/** The hours the first reminder can wait after the cart was left */
export const FIRST_HOURS = [1, 3, 6, 12, 24] as const;
/** The hours a later reminder can wait after the one before it (1, 2, 3, 5 and 7 days) */
export const LATER_HOURS = [24, 48, 72, 120, 168] as const;
/** The most characters of his message, per language */
export const CART_MESSAGE_MAX = 300;
/* a coupon id as records.ts cleanCoupon keeps it (at most 60 characters), with nothing that could break out of a value */
const COUPON_ID = /^[^\s<>"'\\]{1,60}$/;

export type CartAutoText = { ar: string; en: string };
export type CartAuto = {
  on: boolean;
  first: number;
  /* 0: no second (or third) reminder */
  second: number;
  third: number;
  items: boolean;
  message: boolean;
  text: CartAutoText;
  /* a coupon's id, or "" for none */
  coupon: string;
};

/** A new store's choice (SAMPLE values, not decided by the owner): off; when on, the first reminder 3 hours after the
    cart was left and a second one a day later; the products shown; no message and no code */
export const CART_AUTO_DEFAULT: CartAuto = { on: false, first: 3, second: 24, third: 0, items: true, message: false, text: { ar: "", en: "" }, coupon: "" };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/* room for a text over the limit to be kept long enough to be refused, never quietly cut */
const ROOM = 2;
/* a whole tag pasted in (<b>, <script>…</script>) goes, not just its brackets */
const noTags = (v: unknown) => (typeof v === "string" ? v.replace(/<\/?[a-z][^<>]*>/gi, "") : v);

/** His message cleaned as it is kept: plain text, a few short paragraphs (the email shows it as text, never as HTML) */
export const cleanCartText = (v: unknown): CartAutoText => {
  const o = isObj(v) ? v : {};
  return { ar: cleanLines(noTags(o.ar), CART_MESSAGE_MAX * ROOM), en: cleanLines(noTags(o.en), CART_MESSAGE_MAX * ROOM) };
};
/** The languages whose message is over the limit */
export const cartTextTooLong = (t: CartAutoText): ("ar" | "en")[] => (["ar", "en"] as const).filter((l) => t[l].length > CART_MESSAGE_MAX);

/** The later choices Diwan's least gap allows (a gap above them all leaves the longest one) */
export const laterHours = (gapHours: number): number[] => {
  const ok = LATER_HOURS.filter((h) => h >= gapHours);
  return ok.length ? [...ok] : [LATER_HOURS[LATER_HOURS.length - 1]];
};

export type CartAutoProblem = "first" | "second" | "third" | "text" | "coupon";

/* a later step as Diwan allows it now: 0 stays 0 (none); one closer than Diwan's least gap (saved before he raised it)
   becomes the shortest choice that waits the gap */
const fitLater = (h: number, later: number[]) => (h ? (later.find((x) => x >= h) ?? later[later.length - 1]) : 0);

/** His steps fitted to Diwan's limits now (the page shows these, and the server keeps these): steps past Diwan's most
    reminders a cart are dropped (their pickers are not shown, so he could never change them), a third without a second
    goes, and a step closer than Diwan's least gap waits the gap (the shortest choice that does). The rest is kept as it
    is. */
export function fitCartAuto<T extends Pick<CartAuto, "second" | "third">>(s: T, limits: { max: number; gapHours: number }): T {
  const later = laterHours(limits.gapHours);
  const second = limits.max >= 2 ? fitLater(s.second, later) : 0;
  const third = limits.max >= 3 && second ? fitLater(s.third, later) : 0;
  return { ...s, second, third };
}

/** His choices as sent from the page, checked: what is kept, or why not. A time that is none of the choices, or a
    message over the limit, is refused (never cut). The steps are then fitted to Diwan's limits now (fitCartAuto): a
    step past Diwan's most, or one he saved before Diwan raised its least gap, never stops a save (even turning
    reminders off). */
export function checkCartAuto(v: unknown, limits: { max: number; gapHours: number }): { ok: true; value: CartAuto } | { ok: false; problem: CartAutoProblem; long?: ("ar" | "en")[] } {
  const o = isObj(v) ? v : {};
  const first = Number(o.first);
  if (!(FIRST_HOURS as readonly number[]).includes(first)) return { ok: false, problem: "first" };
  const second = Number(o.second ?? 0);
  if (second !== 0 && !(LATER_HOURS as readonly number[]).includes(second)) return { ok: false, problem: "second" };
  const third = Number(o.third ?? 0);
  if (third !== 0 && !(LATER_HOURS as readonly number[]).includes(third)) return { ok: false, problem: "third" };
  const text = cleanCartText(o.text);
  const long = cartTextTooLong(text);
  if (long.length) return { ok: false, problem: "text", long };
  const coupon = typeof o.coupon === "string" ? o.coupon.trim() : "";
  if (coupon && !COUPON_ID.test(coupon)) return { ok: false, problem: "coupon" };
  return { ok: true, value: fitCartAuto({ on: o.on === true, first, second, third, items: o.items !== false, message: o.message === true, text, coupon }, limits) };
}

/** Each reminder's wait in hours, in order (the first after the cart was left, each next after the one before), as many
    as Diwan allows now, each later one at least Diwan's gap: the steps fitted as his page shows them (fitCartAuto). The
    sweep's query in server/storeCarts.ts picks due carts by the same rule. */
export function cartSteps(s: Pick<CartAuto, "first" | "second" | "third">, limits: { max: number; gapHours: number }): number[] {
  const f = fitCartAuto(s, limits);
  const out = [s.first];
  if (f.second) out.push(f.second);
  if (f.second && f.third) out.push(f.third);
  return out.slice(0, Math.max(1, limits.max));
}
