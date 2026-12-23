/* The rules for what a merchant saves about himself and his store: his account, his profile, the first-time setup,
   and his support tickets.

   Today these records live in his browser, where anyone can change them, so every page reads them back through
   these functions: a missing or wrong field becomes a safe empty value instead of breaking the page. Once Bastah has
   a backend, the server must run the same functions on every request before it saves anything. No React and no
   browser APIs in this file, so the server can import it as it is. */

import { savedMobile, typedPhone } from "./phone";
import { cleanDate, cleanLine, cleanLines, cleanMoney, emailOf, isSlug, safeColor, safeImage, safeStoredImage } from "./safe";
import type { SavedSetup } from "./setup";
import { PRODUCT_MAX } from "./records";
import { PRODUCT_KINDS, productKind, productSizes, savedCities, savedFreeOwn, savedOwnSpeeds, savedPays, type ProductKind } from "./safeOrder";

/** The longest each field may be. The form fields use the same numbers. */
export const ACCOUNT_LIMITS = {
  name: 60,
  storeName: 40,
  description: 200,
  productName: 80,
  shipName: 60,
  city: 40,
  address: 120,
  /* his standing note for Bastah Ship's courier (Delivery options) */
  courierNote: 200,
  subject: 80,
  message: 1000,
  tickets: 200,
  /* their own delivery fee per order, in JOD (the same cap as Bastah Ship's price in Diwan) */
  shipFee: 100,
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const whole = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fallback;
const time = (v: unknown) => whole(v, 0, 8.64e15, 0);

/** A mobile number as it is saved: +9627XXXXXXXX when it is a Jordan mobile, otherwise what he typed (cleaned). A +962 field
    shows it with shownMobile. */
export const savedPhone = (v: unknown) => (typeof v === "string" ? savedMobile(v) || typedPhone(v) : "");

/* ---------------- accounts ---------------- */

/** What to tell him when passwordProblem (safe.ts) finds a password too long, only spaces or easy to guess. */
export const passwordError = {
  long: { en: "Use 128 characters or fewer", ar: "استخدم 128 حرفًا أو أقل" },
  blank: { en: "The password can't be only spaces", ar: "لا يمكن أن تكون كلمة المرور مسافات فقط" },
  common: { en: "This password is too easy to guess. Mix letters and numbers, and avoid common words.", ar: "كلمة المرور هذه سهلة التخمين. اجمع بين الحروف والأرقام وتجنّب الكلمات الشائعة." },
};

/* ---------------- profile (the settings page) ---------------- */

export type Profile = { name: string; email: string; phone: string; dob: string; gender: "male" | "female" | ""; city: string };

/** The earliest date of birth accepted, and what to say for one before it (or one that does not exist). */
export const DOB_MIN = "1900-01-01";
export const dobError = { en: "Enter a real date of birth.", ar: "أدخل تاريخ ميلاد صحيحًا." };

export function cleanProfile(v: unknown): Profile {
  const p = obj(v) ?? {};
  return {
    name: cleanLine(p.name, ACCOUNT_LIMITS.name),
    /* kept as typed (but cleaned) so a wrong saved email can still be seen and corrected */
    email: emailOf(p.email) || cleanLine(p.email, 254),
    phone: savedPhone(p.phone),
    dob: cleanDate(p.dob, DOB_MIN),
    gender: p.gender === "male" || p.gender === "female" ? p.gender : "",
    city: cleanLine(p.city, ACCOUNT_LIMITS.city),
  };
}

const PROFILE_FIELDS = ["name", "email", "phone", "dob", "gender", "city"] as const;
/** What he changed since the profile was loaded (`was`): the only fields a save sends, so one that never loaded is never
    sent empty (app/api/account keeps a field that is left out). `clean`: `now` as it is saved. */
export const profileChanges = (now: Profile, was: Profile, clean: Profile = now): Partial<Profile> =>
  Object.fromEntries(PROFILE_FIELDS.filter((k) => now[k] !== was[k]).map((k) => [k, clean[k]]));
/** The form once the server's copy (`to`) is here: each field he left as it was (`from`) follows it, one he typed in
    meanwhile stays */
export const profileFollows = (now: Profile, from: Profile, to: Profile): Profile =>
  ({ ...now, ...Object.fromEntries(PROFILE_FIELDS.filter((k) => now[k] === from[k]).map((k) => [k, to[k]])) });

/* ---------------- first-time setup ---------------- */

export function cleanSetup(v: unknown, tasks = 6): SavedSetup | null {
  const s = obj(v);
  if (!s) return null;
  const done = Array.from({ length: tasks }, (_, i) => (Array.isArray(s.done) ? s.done[i] === true : false));
  const pr = obj(s.product);
  const price = typeof pr?.price === "string" || typeof pr?.price === "number" ? cleanMoney(pr.price) : "";
  const sh = obj(s.shipping);
  return {
    name: cleanLine(s.name, ACCOUNT_LIMITS.storeName),
    description: cleanLines(s.description, ACCOUNT_LIMITS.description),
    ...(cleanLines(s.descriptionEn, ACCOUNT_LIMITS.description) ? { descriptionEn: cleanLines(s.descriptionEn, ACCOUNT_LIMITS.description) } : {}),
    /* Salla's dark teal was the colour every new store started with until 15 Dec 2026, never one he picked: such a store
       shows Bastah's Lavender instead (owner, 18 Dec 2026) */
    color: ((c) => (c === "#004956" ? "#ae72ff" : c))(safeColor(s.color, "#ae72ff")),
    phone: savedPhone(s.phone),
    /* left out until the setup step was answered (then "" means no WhatsApp) */
    ...(typeof s.whatsapp === "string" ? { whatsapp: savedPhone(s.whatsapp) } : {}),
    slug: isSlug(s.slug) ? s.slug : "",
    done,
    pickup: s.pickup === true,
    /* designer/image.ts turns every logo (an SVG too) into a PNG, so an SVG or a link to another site is never kept */
    logo: safeStoredImage(s.logo) || undefined,
    product: pr
      ? {
          /* the product form's kinds. Setup saved before them had a `type`: 0 shipped (and the old 3, food) becomes a
             regular product, 1 a file and 2 a card or code become a digital product */
          kind: PRODUCT_KINDS.includes(pr.kind as ProductKind) ? productKind(pr.kind) : pr.type === 1 || pr.type === 2 ? "digital" : "standard",
          ...(productSizes(pr).length ? { sizes: productSizes(pr) } : {}),
          ...(pr.shipping === false ? { shipping: false } : {}),
          name: cleanLine(pr.name, ACCOUNT_LIMITS.productName),
          price,
          ...(pr.quantity !== undefined ? { quantity: whole(pr.quantity, 0, 9_999_999, 0) } : {}),
          /* the cropped picture: picture data only, the same rule as every stored picture */
          ...(safeStoredImage(pr.image) ? { image: safeStoredImage(pr.image) } : {}),
          ...(cleanLines(pr.description, PRODUCT_MAX.description) ? { description: cleanLines(pr.description, PRODUCT_MAX.description) } : {}),
          ...(pr.id !== undefined ? { id: whole(pr.id, 1, Number.MAX_SAFE_INTEGER, 1) } : {}),
        }
      : null,
    shipping: sh
      ? {
          mode: sh.mode === "seen" ? "seen" : "own",
          kind: whole(sh.kind, 0, 20, 0),
          name: cleanLine(sh.name, ACCOUNT_LIMITS.shipName),
          phone: savedPhone(sh.phone),
          city: cleanLine(sh.city, ACCOUNT_LIMITS.city),
          address: cleanLine(sh.address, ACCOUNT_LIMITS.address),
          /* only his own courier has a fee of his; a fee that is not a valid amount is dropped (delivery is then free) */
          ...(sh.mode !== "seen" && cleanMoney(sh.fee, ACCOUNT_LIMITS.shipFee) !== "" ? { fee: Number(cleanMoney(sh.fee, ACCOUNT_LIMITS.shipFee)) } : {}),
          /* his own courier's cities: only names on the list; none left means every city (the key is left out) */
          ...(sh.mode !== "seen" && savedCities(sh.cities).length ? { cities: savedCities(sh.cities) } : {}),
          /* his note for Bastah Ship's courier at pickup, cleaned like his other text (lines kept): kept with his own courier
             too, as the pickup city and address are, for when he goes back (nobody is shown it then: server/shops.ts) */
          ...(cleanLines(sh.courierNote, ACCOUNT_LIMITS.courierNote).trim() ? { courierNote: cleanLines(sh.courierNote, ACCOUNT_LIMITS.courierNote).trim() } : {}),
          /* his own courier's options (each checked: safeOrder savedOwnSpeeds) and the ones his free delivery covers */
          ...(sh.mode !== "seen" && savedOwnSpeeds(sh.options).length ? { options: savedOwnSpeeds(sh.options) } : {}),
          ...(sh.mode !== "seen" && savedFreeOwn(sh.free, savedOwnSpeeds(sh.options)) ? { free: savedFreeOwn(sh.free, savedOwnSpeeds(sh.options)) } : {}),
        }
      : null,
    /* the ways to pay he chose: known ways only; left out (an older store) means every way Bastah has on */
    ...(savedPays(s.pays) ? { pays: savedPays(s.pays) } : {}),
  };
}

/** What to say when the store address is well formed but belongs to the platform (RESERVED_SLUGS in safe.ts). */
/* also for a link with a rude word in it: the same words, without saying which word */
/* the mock-up's words (Store link page, 6 Dec 2026), the same in the store setup */
export const reservedSlugError = { en: "This link is reserved by Bastah, you can’t take it. Try another name.", ar: "هذا الرابط محجوز لبسطة، لا يمكنك أخذه. جرّب اسمًا آخر." };

/* ---------------- support tickets ---------------- */

/* pictures: up to 5 screenshots he attached (small data URLs in this prototype; the backend will keep them as uploaded files) */
/* kind: what the designer's "Bug or idea?" button sent (none: a ticket written in Support, or an older report) */
export type Ticket = { id: string; subject: string; category: number; message: string; status: 0 | 1; created: number; pictures?: string[]; kind?: "bug" | "idea" };

/** How many pictures a ticket can have */
export const TICKET_PICTURES = 5;

/** A ticket is sent only when the subject has 3 and the message 10 characters that can be seen. */
export const TICKET_MIN = { subject: 3, message: 10 };

/** Bug or idea, for the badge and the filter in Support: what the ticket says it is; else the "Suggestions" category is an idea,
    and a "Technical issue" or an older designer report (sent before reports had a kind) is a bug; anything else is neither */
export function ticketKind(t: Ticket): "bug" | "idea" | undefined {
  if (t.kind) return t.kind;
  if (t.category === 4) return "idea";
  if (t.category === 2 || t.subject === "Bug in the theme designer" || t.subject === "خطأ في مصمم الثيم") return "bug";
  return undefined;
}

export function cleanTickets(v: unknown, categories = 10): Ticket[] {
  if (!Array.isArray(v)) return [];
  const out: Ticket[] = [];
  for (const item of v.slice(0, ACCOUNT_LIMITS.tickets)) {
    const t = obj(item);
    if (!t) continue;
    const id = typeof t.id === "string" && /^#\d{1,9}$/.test(t.id) ? t.id : "";
    const subject = cleanLine(t.subject, ACCOUNT_LIMITS.subject);
    if (!id || !subject || out.some((x) => x.id === id)) continue;
    out.push({ id, subject, category: whole(t.category, 0, categories - 1, 0), message: cleanLines(t.message, ACCOUNT_LIMITS.message), status: t.status === 1 ? 1 : 0, created: time(t.created), pictures: (Array.isArray(t.pictures) ? t.pictures : []).filter((p): p is string => typeof p === "string" && !!safeImage(p)).slice(0, TICKET_PICTURES), ...(t.kind === "bug" || t.kind === "idea" ? { kind: t.kind } : {}) });
  }
  return out;
}
