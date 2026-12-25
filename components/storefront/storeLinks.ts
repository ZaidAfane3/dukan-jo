/* Where the links of a store's design lead: its pages, parts, categories, products and social accounts. */

import { categoryOfLink, isPhoneLink, productOfLink } from "./categoryLinks";
import { matchCategory } from "./useStoreData";
import type { CategoryItem } from "./categories";
import { jordanNumber } from "../phone";
import { latin } from "../digits";

/** Whether a link leads to a category or a product the store no longer has (renamed, deleted or hidden), or to a part
    of the home page the design no longer has: the menus, the header, the footer and the sidebar leave such a link out
    (menu test #5, #12; the designer marks it in red) */
export function linkGoneIn(l: string | undefined, data: { categories: string[]; catList?: CategoryItem[]; products: { id: number }[] }, sections?: { id: string }[]): boolean {
  /* a part of the home page this design does not have (another theme was put on since: menu test #12) */
  if (sections && resolveLink(l ?? "")?.kind === "section") {
    const id = (l ?? "").trim();
    return id !== "footer" && !sections.some((s) => s.id === id);
  }
  const named = categoryOfLink(l);
  if (named !== null) return !matchCategory(named, data.categories, data.catList);
  const pid = productOfLink(l);
  return pid !== null && !data.products.some((p) => p.id === pid);
}

/* Where a link the merchant wrote leads: a page of the store ("page:5", "dead" when that page is gone), a part of the page, or an address.
   mailto:, tel:, sms: and whatsapp: stay as written (in the same tab); a bare email or phone number becomes one; "@name" in a social
   field becomes that network's profile; javascript:/data: and loose words (spaces, no dot) are not links. */
export type Resolved = { kind: "page"; id: number } | { kind: "section"; id: string } | { kind: "cat"; name: string } | { kind: "product"; id: number } | { kind: "url"; href: string; blank: boolean } | { kind: "dead" } | null;
export type Network = "instagram" | "facebook" | "x" | "youtube" | "snapchat" | "tiktok";
const profileOf: Record<Network, string> = { instagram: "https://instagram.com/", facebook: "https://facebook.com/", x: "https://x.com/", youtube: "https://youtube.com/@", snapchat: "https://snapchat.com/add/", tiktok: "https://tiktok.com/@" };
export function resolveLink(raw: string, opts: { pages?: number[]; sections?: string[]; social?: Network } = {}): Resolved {
  const l = (raw ?? "").trim();
  if (!l) return null;
  const pg = /^page:(\d+)$/.exec(l);
  if (pg) return !opts.pages || opts.pages.includes(Number(pg[1])) ? { kind: "page", id: Number(pg[1]) } : { kind: "dead" };
  /* a category of the store ("cat:Women", categoryLinks.ts) */
  const named = categoryOfLink(l);
  if (named !== null) return { kind: "cat", name: named };
  /* a product of the store ("product:12"): its page, or all the products once it is gone (linkProps in sectionBase.tsx) */
  const pid = productOfLink(l);
  if (pid !== null) return { kind: "product", id: pid };
  if (/^(javascript|data|vbscript|file):/i.test(l)) return null;
  if (/^(mailto|tel|sms|whatsapp):/i.test(l)) return { kind: "url", href: l, blank: false };
  /* any other kind of link (javascript:, data:, vbscript:, …) is never one, only "shop.com:8080" (a port) */
  if (/^[a-z][a-z0-9+.-]*:/i.test(l) && !/^https?:/i.test(l) && !/^[a-z0-9.-]+:\d+(\/|$)/i.test(l)) return null;
  if (/^https?:\/\//i.test(l)) return /\s/.test(l) ? null : { kind: "url", href: l, blank: true };
  if (opts.social && /^@?[\w.-]+$/.test(l) && (l.startsWith("@") || !l.includes("."))) return { kind: "url", href: profileOf[opts.social] + l.replace(/^@/, ""), blank: true };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l)) return { kind: "url", href: `mailto:${l}`, blank: false };
  if (isPhoneLink(l)) return { kind: "url", href: `tel:${l.startsWith("+") ? "+" : ""}${l.replace(/\D/g, "")}`, blank: false };
  if (/\s/.test(l)) return null;
  if (!l.includes(".")) return !opts.sections || opts.sections.includes(l) ? { kind: "section", id: l } : null;
  return { kind: "url", href: `https://${l}`, blank: true };
}

/* The contact lines as links: WhatsApp and Telegram open the chat (a local 07… number gets Jordan's 962).
   A Jordan number is read the way the designer accepts it (jordanNumber): "+962 079…", "00962 79…", "٠٧٩…" all give
   962 and the number without its 0, never "9620791…", which WhatsApp and phones don't know. */
const digitsOf = (s: string) => latin(s).replace(/\D/g, "");
export const whatsappHref = (s: string) => {
  const v = s.trim();
  if (/^(https?:\/\/)?(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(v)) return /^https?:/i.test(v) ? v : `https://${v}`;
  const jo = jordanNumber(v);
  if (jo) return `https://wa.me/962${jo}`;
  let d = digitsOf(v);
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = `962${d.slice(1)}`;
  return d.length >= 8 ? `https://wa.me/${d}` : "";
};
export const telegramHref = (s: string) => {
  const v = s.trim();
  if (/^(https?:\/\/)?(t|telegram)\.me\//i.test(v)) return /^https?:/i.test(v) ? v : `https://${v}`;
  if (/^\+?[\d\s-]+$/.test(latin(v)) && digitsOf(v).length >= 7) return `https://t.me/+${jordanNumber(v) ? `962${jordanNumber(v)}` : digitsOf(v)}`;
  const h = v.replace(/^@/, "");
  return /^\w{3,}$/.test(h) ? `https://t.me/${h}` : "";
};
