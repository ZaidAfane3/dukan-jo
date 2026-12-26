/* What a store may promise in its perks, ribbon and cover: only the ways to pay, the delivery and the returns it really has. */

import { orderPays, storeDelivery } from "../safeOrder";
import { returnsLine, returnsWords, type ReturnDays } from "../returnsPromise";
import type { Lang } from "../content";
import type { StoreData } from "./useStoreData";
import { shipCityLists, storePays, type StorePay } from "../platformPublic";
import type { PublicSettings } from "../diwan/platformSettings";
import { inLang } from "./sectionBase";

/** What the store really offers now, for the promises its pages make (the perks, the cover line, the ribbon, the free
    delivery offer): the ways to pay its checkout takes (his choice among what Bastah has on: safeOrder orderPays) and
    whether it delivers to a door (safeOrder storeDelivery), worked out as the checkout does (Cart.tsx) */
/* `returns`: the store's return policy customers can open in this language (its page id), null when it has none (pages
   test 18 Dec 2026: a store with its return policy hidden still promised «إرجاع سهل»); left out, not known (kept).
   `returnDays`: the days it takes returns for, null when its customers can't ask (returnsPromise.ts) */
export type Sells = { pays: StorePay[]; delivers: boolean; returns?: number | null; returnDays?: ReturnDays };
export function sellsOf(platform: Pick<PublicSettings, "payment_methods" | "dukkan_ship">, d: Pick<StoreData, "shipMode" | "ownFee" | "ownCities" | "pays" | "returnDays"> & { pages?: StoreData["pages"] }): Sells {
  return {
    pays: orderPays(storePays(platform), d.pays),
    delivers: storeDelivery(d.shipMode, { price: platform.dukkan_ship.price, cities: shipCityLists(platform) }, { fee: typeof d.ownFee === "number" ? d.ownFee : undefined, cities: d.ownCities }) !== null,
    returns: d.pages?.find((pg) => pg.legal === "returns")?.id ?? null,
    returnDays: d.returnDays,
  };
}

/* The payment line the themes start a perk with ("Cards, CliQ or cash"...) promises ways to pay, so it is written from
   the ways the checkout offers now (his choice among the ways Bastah has on in Diwan: sellsOf), the same live list. With
   none on, the perk is not shown. A line the merchant wrote himself stays his own words. A perk promising delivery (the
   truck, or a title about delivery) is not shown by a store that does not deliver to a door. */
const STOCK_PAY_LINES = new Set(["cards, cliq or cash", "بطاقة أو كليك أو نقدًا", "or cash on delivery", "أو عند الاستلام"]);
/* words that promise home delivery (the ribbon's "Fast delivery", a perk's "Free shipping") */
const DELIVERY_WORDS = /توصيل|يوصل|نوصل|شحن مجاني|deliver|shipping/i;
/* words that promise returns or exchanges (the perk's «إرجاع سهل» / "Easy returns", a ribbon's "Returns within 14 days"):
   only a store with a return policy its customers can open makes them (Sells.returns) */
export const RETURN_WORDS = /إرجاع|ارجاع|استرجاع|استرداد|استبدال|\breturns?\b|\bexchanges?\b|\brefunds?\b/i;
/** Whether a perk promises returns: its returns icon, or words about returns in its title */
export const promisesReturns = (p: { icon?: string; title?: Partial<Record<Lang, string>> }) => p.icon === "returns" || RETURN_WORDS.test(`${p.title?.en ?? ""} ${p.title?.ar ?? ""}`);
const payNames = { en: { card: "cards", cliq: "CliQ", cash: "cash" }, ar: { card: "بطاقة", cliq: "كليك", cash: "نقدًا" } };
const payOnly = { en: { card: "By card", cliq: "By CliQ", cash: "Cash on delivery" }, ar: { card: "بالبطاقة", cliq: "عبر كليك", cash: "الدفع عند الاستلام" } };
function payLine(pays: StorePay[], lang: Lang): string {
  /* cards first, then CliQ, then cash, as the line always read */
  const on = (["card", "cliq", "cash"] as const).filter((p) => pays.includes(p));
  if (on.length === 1) return payOnly[lang][on[0]];
  const names = on.map((p) => payNames[lang][p]);
  const line = lang === "ar" ? names.join(" أو ") : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
  return line.charAt(0).toUpperCase() + line.slice(1);
}
type PerkItem = { icon?: string; title?: Partial<Record<Lang, string>>; desc: Partial<Record<Lang, string>> };
/* a perk with no title and no line in this language (and no picture of his own) has nothing to say: an empty box */
const perkBlank = (p: PerkItem & { image?: string }, lang: Lang) => !inLang(p.title, lang) && !inLang(p.desc, lang) && !(p.icon === "image" && p.image);
/** A perk's line as shown in `lang`: the live payment line in place of a stock one; null hides the perk (no words, no way to pay,
    a delivery promise from a store that does not deliver, or a returns promise from a store with no return policy its
    customers can open) */
export const perkLineWith = (sells: Sells) => (p: PerkItem, lang: Lang): string | null => {
  if (perkBlank(p, lang)) return null;
  if (!sells.delivers && (p.icon === "truck" || DELIVERY_WORDS.test(`${p.title?.en ?? ""} ${p.title?.ar ?? ""}`))) return null;
  if (sells.returns === null && promisesReturns(p)) return null;
  /* Bastah's own returns line says the store's days, and none when customers can't ask */
  const shown = returnsLine(p, lang, sells.returnDays);
  if (shown === null) return null;
  if (!STOCK_PAY_LINES.has(shown.trim().toLowerCase())) return shown;
  return sells.pays.length ? payLine(sells.pays, lang) : null;
};
/** Why customers don't see this perk in `lang` (perkLineWith): "delivery" when it promises delivery from a store that does
    not deliver to a door, "pay" when it promises ways to pay and none is on, "returns" when it promises returns and the
    store has no return policy customers can open, "asks" when its customers can't ask for a return, "words" when it has none in this language, null when they see it. The designer's perk
    card says it, since the preview leaves it out like the live store (designer notes: a perk missing on the live store) */
export function perkHiddenBy(p: PerkItem, lang: Lang, sells: Sells): "delivery" | "pay" | "returns" | "asks" | "words" | null {
  if (perkLineWith(sells)(p, lang) !== null) return null;
  if (perkBlank(p, lang)) return "words";
  if (sells.returns === null && promisesReturns(p) && (sells.delivers || !(p.icon === "truck" || DELIVERY_WORDS.test(`${p.title?.en ?? ""} ${p.title?.ar ?? ""}`)))) return "returns";
  if (!sells.delivers && (p.icon === "truck" || DELIVERY_WORDS.test(`${p.title?.en ?? ""} ${p.title?.ar ?? ""}`))) return "delivery";
  return returnsLine(p, lang, sells.returnDays) === null ? "asks" : "pay";
}
/** The ribbon's words in `lang`: one promising delivery is left out by a store that does not deliver */
export const ribbonWords = (items: Partial<Record<Lang, string>>[], lang: Lang, sells: Sells): string[] => {
  return items.filter((x) => (sells.delivers || !DELIVERY_WORDS.test(`${x.en ?? ""} ${x.ar ?? ""}`)) && (sells.returns !== null || !RETURN_WORDS.test(`${x.en ?? ""} ${x.ar ?? ""}`))).map((x) => returnsWords(inLang(x, lang), lang, sells.returnDays)).filter(Boolean);
};
/* The cover line the default design starts with promises delivery across Jordan; a store that does not deliver shows it
   without that promise (a line the merchant wrote himself stays his own words) */
const STOCK_HERO_LINES: Record<string, string> = {
  "Fresh picks, fair prices and quick delivery across Jordan.": "Fresh picks and fair prices.",
  "منتجات مختارة بعناية وأسعار عادلة وتوصيل سريع في كل أنحاء الأردن.": "منتجات مختارة بعناية وأسعار عادلة.",
};
export const heroLine = (b: { en: string; ar: string }, delivers: boolean) =>
  delivers || !(STOCK_HERO_LINES[b.en?.trim() ?? ""] || STOCK_HERO_LINES[b.ar?.trim() ?? ""])
    ? b
    : { en: STOCK_HERO_LINES[b.en?.trim() ?? ""] ?? b.en, ar: STOCK_HERO_LINES[b.ar?.trim() ?? ""] ?? b.ar };
