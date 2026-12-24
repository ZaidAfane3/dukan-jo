import type { Lang } from "../content";
import type { Payment } from "../safeOrder";
import { cleanLine, cleanLines, cleanMoney, isNewSlug, safeColor, safeStoredImage } from "../safe";
import { ACCOUNT_LIMITS } from "../safeAccount";
import type { SavedSetup } from "../setup";

/* What a visitor typed into the landing page's story (components/story): his store's name, what he sells, its link, products, colour, short
   description and ways to pay. It is kept in this browser only, until he makes his account: SignupForm.tsx then puts it into
   his new store (carryDraft.ts), so nothing he entered is typed twice. Only what he entered himself is here; the sample
   products and words the story shows meanwhile (storyContent.ts) are never saved and never carried. */

/** "bastah-": this browser's own key, never part of an account's store (browserKeys.ts) */
export const DRAFT_KEY = "bastah-story";
/** Told to the page's other parts when the draft changes */
export const DRAFT_EVENT = "bastah-story";
/* a draft nobody came back for is forgotten (a shared computer, a visitor who changed his mind) */
const KEEP_MS = 14 * 24 * 60 * 60 * 1000;
export const MAX_STORY_PRODUCTS = 3;
/** What a new category is typed in at most (records.ts NEW_CATEGORY_MAX, not imported: this file is part of the landing page) */
export const SELLS_MAX = 30;
export const DEFAULT_COLOR = "#ae72ff"; /* a new store's colour (Onboarding.tsx EMPTY_STORE): a saved store colour is a hex */

/** `id`: the sample photo it came from (storyContent.ts), or "own-..." for a photo of his. `image`: the photo's address
    (/demo/...) or picture data. `price`: as typed. `qty`: how many he has, as typed ("": no limit) */
export type StoryProduct = { id: string; name: string; price: string; image: string; qty?: string };
/** What he sells: the kinds we have photos of (storyContent.ts KINDS), and one of his own words (`sells`). They become his
    store's categories (carryDraft.ts) */
export const KIND_IDS = ["clothing", "shoes", "perfume", "accessories"] as const;
export type Kind = (typeof KIND_IDS)[number];
/** `pays`: undefined until he touches a switch */
export type StoryDraft = { name: string; kinds: Kind[]; sells: string; slug: string; color: string; about: string; aboutLang: Lang; products: StoryProduct[]; pays?: Payment[] };

export const EMPTY_DRAFT: StoryDraft = { name: "", kinds: [], sells: "", slug: "", color: "", about: "", aboutLang: "ar", products: [] };

const PAYS: Payment[] = ["cliq", "card", "cash"];
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Anything can be written into a browser's storage: every field is checked as the setup's own are (safeAccount.ts cleanSetup) */
export function cleanDraft(v: unknown): StoryDraft {
  const d = obj(v);
  if (!d) return EMPTY_DRAFT;
  const seen = new Set<string>();
  const products = (Array.isArray(d.products) ? d.products : []).flatMap((x): StoryProduct[] => {
    const p = obj(x);
    const image = safeStoredImage(p?.image);
    if (!p || !image || typeof p.id !== "string" || !p.id || seen.has(p.id)) return [];
    seen.add(p.id);
    return [{ id: p.id.slice(0, 40), image, name: cleanLine(p.name, ACCOUNT_LIMITS.productName), price: typeof p.price === "string" ? cleanMoney(p.price) : "", ...(typeof p.qty === "string" && /^\d{1,5}$/.test(p.qty) ? { qty: p.qty } : {}) }];
  });
  return {
    name: cleanLine(d.name, ACCOUNT_LIMITS.storeName),
    kinds: KIND_IDS.filter((k) => Array.isArray(d.kinds) && (d.kinds as unknown[]).includes(k)),
    sells: cleanLine(d.sells, SELLS_MAX),
    slug: isNewSlug(d.slug) ? d.slug : "",
    color: d.color ? safeColor(d.color, "") : "",
    about: cleanLines(d.about, ACCOUNT_LIMITS.description),
    aboutLang: d.aboutLang === "en" ? "en" : "ar",
    products: products.slice(0, MAX_STORY_PRODUCTS),
    ...(Array.isArray(d.pays) ? { pays: PAYS.filter((p) => (d.pays as unknown[]).includes(p)) } : {}),
  };
}

/** Whether he entered anything at all */
export const hasDraft = (d: StoryDraft): boolean => !!(d.name || d.kinds.length || d.sells || d.slug || d.color || d.about || d.products.length || d.pays);

/** A product that can go into his product list as it is: a photo, a name and a price (records.ts productProblems) */
export const productReady = (p: StoryProduct): boolean => cleanLine(p.name, ACCOUNT_LIMITS.productName).length >= 2 && Number(cleanMoney(p.price)) > 0;

export function readDraft(): StoryDraft {
  try {
    const raw = obj(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null"));
    if (!raw) return EMPTY_DRAFT;
    if (!(typeof raw.at === "number" && Date.now() - raw.at < KEEP_MS)) {
      localStorage.removeItem(DRAFT_KEY);
      return EMPTY_DRAFT;
    }
    return cleanDraft(raw.draft);
  } catch {
    return EMPTY_DRAFT;
  }
}

/** False when the browser could not keep it (storage full or blocked) */
export function writeDraft(d: StoryDraft): boolean {
  try {
    if (hasDraft(d)) localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), draft: d }));
    else localStorage.removeItem(DRAFT_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Whether this page load starts the story over (owner, 24 Dec 2026: a refresh resets it): the landing page refreshed, or
    opened anew. Coming back to it from our own pages (the sign-up page, the other language) or with the browser's back
    button keeps what he entered, and any other page (the sign-up page refreshed) never touches it. */
export function startsOver(load: { path: string; type: string; referrer: string; origin: string }): boolean {
  if (!/^\/(en\/?)?$/.test(load.path)) return false;
  if (load.type === "reload") return true;
  if (load.type === "back_forward") return false;
  try {
    return new URL(load.referrer).origin !== load.origin;
  } catch {
    return true; /* no page before it */
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage blocked: nothing was kept */
  }
}

/** The draft put into a new account's setup. `slugOk`: the link is still free (asked just before). The store identity and
    link steps are done when what they require was given; the products are added by carryDraft.ts, which knows their ids. The
    ways to pay are kept but their step is not ticked: it also asks how he delivers. */
export function draftIntoSetup(setup: SavedSetup, d: StoryDraft, slugOk: boolean): SavedSetup {
  const slug = slugOk && isNewSlug(d.slug) ? d.slug : "";
  const done = setup.done.map((was, i) => was || (i === 0 && d.name.length > 0) || (i === 2 && slug !== ""));
  return {
    ...setup,
    name: d.name || setup.name,
    color: d.color || setup.color,
    slug: slug || setup.slug,
    ...(d.about && d.aboutLang === "ar" ? { description: d.about } : {}),
    ...(d.about && d.aboutLang === "en" ? { descriptionEn: d.about } : {}),
    ...(d.pays ? { pays: d.pays } : {}),
    done,
  };
}
