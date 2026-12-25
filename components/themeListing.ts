import { arCount, countNum, lettersText } from "./arCount";
import { plainAmount } from "./digits";
import { cleanLine, cleanLines, visibleLength } from "./safe";
import { roundFils } from "./moneyText";

/* The theme store's list, as Bastah's staff run it from Diwan (/diwan/themes). Shared by the server (which checks
   everything sent to it with these rules) and the pages (which show the same limits).

   Two kinds of theme:
   - "code": a theme written in Bastah's code (components/themes.ts: Misk, Lamma). Its look is the code's; Diwan runs its
     listing: shown or hidden, price, order, and its words (empty words fall back to the code's own).
   - "design": a theme made in Diwan from a copy of a design, edited in the store designer (/design?catalog=<id>) and kept
     on the server. Everything about it is in the database.

   A theme is either live (in the theme store) or hidden (out of it). A new theme starts hidden, so only staff see it
   until it is released; a theme taken out of the store stays with the merchants who bought it. The old draft and review
   steps are gone: start-up turns any left into hidden (server/schema.ts), and they may only move on from there. */

export type Bi = { en: string; ar: string };
export const THEME_STATUSES = ["draft", "review", "live", "hidden"] as const;
export type ThemeStatus = (typeof THEME_STATUSES)[number];
export type ThemeSource = "code" | "design";

/** A theme's listing as the server sends it. Empty words (null) on a code theme mean "the code's own". */
export type ListingRow = {
  id: string;
  source: ThemeSource;
  status: ThemeStatus;
  name: Bi | null;
  tagline: Bi | null;
  about: Bi | null;
  features: Bi[] | null;
  tags: Bi[] | null;
  price: number;
  sort: number;
  featured: boolean;
  demo: { name: Bi; about: Bi; color: string } | null;
  /* a design theme's whole design (StorefrontConfig as plain JSON); never on a code theme */
  design?: unknown;
  releasedAt?: string | null;
  updatedAt?: string;
};

/** Where a theme can go from each step */
export const NEXT_STATUS: Record<ThemeSource, Record<ThemeStatus, ThemeStatus[]>> = {
  code: { draft: ["live", "hidden"], review: ["live", "hidden"], live: ["hidden"], hidden: ["live"] },
  design: { draft: ["live", "hidden"], review: ["live", "hidden"], live: ["hidden"], hidden: ["live"] },
};

export const LISTING_LIMITS = { name: 40, tagline: 120, about: 1200, feature: 140, features: 12, tag: 30, tags: 6, maxPrice: 1000 };

/* A new theme's code name: lowercase letters, digits and dashes. The code's own themes and the merchants' saved designs
   ("mine-...") keep theirs. */
export const THEME_ID = /^[a-z][a-z0-9-]{1,30}$/;
export const CODE_THEME_IDS = ["dukkan", "mada", "atelier", "lamma", "riwaq", "wahj", "nabd", "bareeq", "mawja", "raqmi", "safra", "ghosn", "jawhar", "nada", "lamsa", "atyab", "bayti", "hadiya", "souq", "anaqa", "haqiba", "raneen", "wishah", "zayy", "farha", "layan", "hattaf", "khatwa", "majlis", "masar"];
/* ids a new theme can never take: the code's themes, and "bastah", which the code reads as its default design (themes.ts
   findTheme), so a Diwan theme with it would open as the free default and could not be bought (Diwan's themeIdFor then
   gives it "bastah-2") */
const RESERVED_THEME_IDS = [...CODE_THEME_IDS, "bastah"];
export const themeIdOk = (id: unknown): id is string => typeof id === "string" && THEME_ID.test(id) && !id.startsWith("mine-") && !RESERVED_THEME_IDS.includes(id);

/** English and Arabic words, cleaned; null when both are empty */
export function cleanBi(v: unknown, max: number, multiline = false): Bi | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const clean = multiline ? cleanLines : cleanLine;
  const en = clean(o.en, max);
  const ar = clean(o.ar, max);
  return en || ar ? { en, ar } : null;
}

/** A list of English and Arabic lines (features, tags), cleaned; null when empty */
export function cleanBiList(v: unknown, maxItems: number, max: number): Bi[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.map((x) => cleanBi(x, max)).filter((x): x is Bi => !!x).slice(0, maxItems);
  return out.length ? out : null;
}

/* ---------------- too long, or too many ----------------
   A listing is never cut without a word: what goes over a limit is refused, with its field named, by the form before it
   sends and by the server. */

const LISTING_FIELDS = {
  name: { max: LISTING_LIMITS.name, en: "Name", ar: "الاسم" },
  tagline: { max: LISTING_LIMITS.tagline, en: "Short line", ar: "سطر قصير" },
  about: { max: LISTING_LIMITS.about, en: "About it", ar: "عنه" },
  features: { max: LISTING_LIMITS.feature, items: LISTING_LIMITS.features, en: "What it has", ar: "ما يحتويه" },
  tags: { max: LISTING_LIMITS.tag, items: LISTING_LIMITS.tags, en: "Tags", ar: "الوسوم" },
  demoName: { max: LISTING_LIMITS.name, en: "Sample store's name", ar: "اسم المتجر التجريبي" },
  demoAbout: { max: LISTING_LIMITS.tagline, en: "What the sample store sells", ar: "ماذا يبيع المتجر التجريبي" },
} as const;
type ListingField = keyof typeof LISTING_FIELDS;
/** long: a text (or one line of a list) in `lang` is over `max` characters; many: `count` lines, over `max` */
export type ListingProblem = { field: ListingField; why: "long"; lang: "en" | "ar"; max: number } | { field: ListingField; why: "many"; count: number; max: number };

/* long enough to clean a text without cutting it */
const UNCUT = 1_000_000;

/** The first thing in a listing's words that would not be kept whole, or null */
export function listingProblem(body: Record<string, unknown>): ListingProblem | null {
  const demo = body.demo && typeof body.demo === "object" ? (body.demo as Record<string, unknown>) : {};
  const values: Record<ListingField, unknown> = { name: body.name, tagline: body.tagline, about: body.about, features: body.features, tags: body.tags, demoName: demo.name, demoAbout: demo.about };
  for (const field of Object.keys(LISTING_FIELDS) as ListingField[]) {
    const rule = LISTING_FIELDS[field];
    const items = "items" in rule ? rule.items : 0;
    const list = (items ? (Array.isArray(values[field]) ? (values[field] as unknown[]) : []) : [values[field]])
      .map((x) => ({ whole: cleanBi(x, UNCUT, field === "about"), kept: cleanBi(x, rule.max, field === "about") }))
      .filter((x) => x.whole);
    for (const { whole, kept } of list) for (const lang of ["en", "ar"] as const) if (whole![lang] !== (kept?.[lang] ?? "")) return { field, why: "long", lang, max: rule.max };
    if (items && list.length > items) return { field, why: "many", count: list.length, max: items };
  }
  return null;
}

/** The problem in words, with its limit */
export function listingProblemText(p: ListingProblem, lang: "en" | "ar"): string {
  const name = LISTING_FIELDS[p.field][lang];
  if (p.why === "many")
    return lang === "ar"
      ? `${name}: الحد الأقصى ${arCount(p.max, { one: "سطر واحد", two: "سطران", few: "أسطر", many: "سطرًا" })}، وعددها الآن ${countNum(p.count)}. لم يُحفظ شيء.`
      : `${name}: up to ${p.max} lines, and there are ${p.count} now. Nothing was saved.`;
  const line = "items" in LISTING_FIELDS[p.field];
  return lang === "ar"
    ? `${name} (${p.lang === "ar" ? "بالعربية" : "بالإنجليزية"}): ${line ? "أحد الأسطر" : "النص"} أطول من المسموح، والحد الأقصى ${lettersText(p.max)}${line ? " للسطر" : ""}. لم يُحفظ شيء.`
    : `${name} (${p.lang === "ar" ? "Arabic" : "English"}): ${line ? "a line is" : "it is"} too long, up to ${countNum(p.max)} characters${line ? " a line" : ""}. Nothing was saved.`;
}

export const cleanColor = (v: unknown) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : "#1f0433");

/** A price in JOD, at most 3 decimals; null when it is not one */
export function cleanPrice(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^(?=.*\d)\d*\.?\d*$/.test(plainAmount(v)) ? Number(plainAmount(v)) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > LISTING_LIMITS.maxPrice) return null;
  return roundFils(n);
}

/** What still stops a design theme from going live (nothing for a code theme: its words are in the code) */
export function liveProblem(r: Pick<ListingRow, "source" | "name" | "tagline" | "design">): "name" | "tagline" | "design" | null {
  if (r.source === "code") return null;
  if (!r.name || visibleLength(r.name.en) < 2 || visibleLength(r.name.ar) < 2) return "name";
  if (!r.tagline || !r.tagline.en || !r.tagline.ar) return "tagline";
  if (!r.design || typeof r.design !== "object") return "design";
  return null;
}

/** Every theme's id in its new order, after staff put the featured ones and the others in order (each list whole). Featured
    themes always come first in the store, so each list only trades places among its own: a theme that stops being featured
    goes back among the others where it was, not to the top. `rows`: the list as it is now, in its order. */
export function orderWith(rows: Pick<ListingRow, "id" | "featured">[], featured: string[], others: string[]): string[] {
  let f = 0;
  let o = 0;
  return rows.map((r) => (r.featured ? featured[f++] : others[o++]));
}
