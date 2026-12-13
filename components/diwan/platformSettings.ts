import { latin } from "../digits";
import { cleanEmail, cleanLine, cleanLines, cleanMoney, visibleLength } from "../safe";

/* The platform settings Diwan can change (platform_settings rows), their starting values and the rules each value must pass.
   Plain TypeScript with no browser APIs: the settings route runs the same clean functions on every value it is sent, and the
   settings page uses the types and the starting values. A clean function gives null when the value can't be used. */

/* Dukkan takes no PayPal (removed 2026-11-16): a saved setting that still has it is read without it */
export const PAY_METHODS = ["cod", "cliq", "card"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
/* note: the line shown under the way to pay at checkout, in English and Arabic (either may be empty; components/platformPublic.ts
   noteFor shows the other language when the visitor's is empty) */
export type PaymentMethods = Record<PayMethod, { on: boolean; note: Bi }>;
/** The ways the theme checkout can take a merchant's payment (it has no cash): only the ones Diwan has on are offered */
export const THEME_PAYS = ["card", "cliq"] as const satisfies readonly PayMethod[];
export type ThemePay = (typeof THEME_PAYS)[number];
/** Whether the theme checkout really takes the merchant's money. Not yet: app/api/themes/purchase only records the theme,
    its listed price and the way to pay that was picked. So Diwan shows a theme "bought" as a theme chosen, not charged,
    and never counts it as money received (Payments, Settings' ways to pay, Themes). Turn on with a real checkout. */
export const THEME_CHECKOUT_CHARGES = false;
export type Bi = { en: string; ar: string };
/* Dukkan Ship, Dukkan's own delivery service: its flat price per order (also what a store's customer pays for delivery), the
   cities it picks up from, the short line under the price, the points listed beside it and its delivery speeds (`levels`) */
export type DukkanShip = { price: number; cities: Bi[]; policy: Bi; features: Bi[]; levels: ShipLevels };

/* Dukkan Ship's delivery speeds (spec 13 Dec 2026, docs/ship-options-spec.md): standard (the price above, every city it
   serves, always on), express and same day. Dukkan's team switches each faster one on or off and sets its price, the time
   the customer reads and the cities it runs in (English names from `cities`; null: every city Dukkan Ship serves). Same
   day also has a cut-off: the hour (Jordan time, 1-23) after which it is not offered that day. A merchant then picks
   which of the ones that are on his customers can choose (his setup's shipping.speeds); the customer picks at checkout
   and the server prices it from here (components/safeOrder.ts shipSpeeds). Not decided yet (owner): every value is a
   sample staff change in Diwan. */
export const SHIP_LEVELS = ["standard", "express", "sameDay"] as const;
export type ShipLevel = (typeof SHIP_LEVELS)[number];
/** The faster speeds, the ones Diwan switches on and a merchant chooses to offer */
export const FAST_LEVELS = ["express", "sameDay"] as const satisfies readonly ShipLevel[];
export type FastLevel = (typeof FAST_LEVELS)[number];
export type ShipSpeed = { on: boolean; price: number; time: Bi; cities: string[] | null };
/* `on`: the speed choice as a whole (owner rule, 13 Dec 2026: every option can be switched off in Diwan). Off: no
   merchant sees the speeds and no customer can pick one; Dukkan Ship is its one standard price, exactly as before. */
export type ShipLevels = { on: boolean; standard: { time: Bi }; express: ShipSpeed; sameDay: ShipSpeed & { cutoff: number } };
/** Each speed's name, as the merchant, the customer and Diwan read it */
export const LEVEL_NAMES: Record<ShipLevel, Bi> = {
  standard: { en: "Standard", ar: "عادي" },
  express: { en: "Express", ar: "سريع" },
  sameDay: { en: "Same day", ar: "في نفس اليوم" },
};
/* SAMPLE values, not decided (owner, 13 Dec 2026): standard in 2-3 working days; express 4.000 JOD next day in every city
   Dukkan Ship serves; same day 6.000 JOD in Amman for orders before 1 pm, off until staff turn it on */
const LEVEL_DEFAULTS: ShipLevels = {
  on: true,
  standard: { time: { en: "in 2–3 working days", ar: "خلال 2–3 أيام عمل" } },
  express: { on: true, price: 4, time: { en: "next day", ar: "في اليوم التالي" }, cities: null },
  sameDay: { on: false, price: 6, time: { en: "today, for orders before 1 pm", ar: "اليوم، للطلبات قبل 1 ظهرًا" }, cities: ["Amman"], cutoff: 13 },
};
export type LegalTemplate = { title: Bi; body: Bi };
/* The return, terms and privacy pages a new store starts with (the merchant edits his own copy) */
export const LEGAL_PAGES = ["returns", "terms", "privacy"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];
export type StoreLegalTemplates = Record<LegalPage, LegalTemplate>;
/* How a merchant reaches Dukkan's own support team: shown on the suspended-store page and the website's contact lines.
   An empty field is left out wherever it would be shown. */
export type SupportContact = { phone: string; whatsapp: string; email: string };

/* Dukkan's commission and the Dukkan Card (components/commission.ts, server/commission.ts). Not decided yet (owner,
   12 Dec 2026): these are sample starting values staff change in Diwan, and a store can have its own on its Diwan page
   (shop_commission). rateBp: the commission in hundredths of a percent (250 = 2.5%) of each delivered order's products
   after the discount; payHours: the hours the merchant has to pay it, counted from the end of the store's return period
   for the order (from delivery while there is none); graceDays: the grace after it is late; silver / gold / black: the
   delivered orders each card needs (the Orange card is the start, 0). */
export type CommissionSettings = { rateBp: number; payHours: number; graceDays: number; silver: number; gold: number; black: number };
/* Where merchants pay Dukkan its commission, shown on the Wallet's pay slip: the CliQ alias and the name on it, the bank
   (both languages), the account name and the IBAN */
export type CommissionPayee = { cliqAlias: string; cliqName: string; bank: Bi; accountName: string; iban: string };

export type PlatformSettings = {
  payment_methods: PaymentMethods;
  dukkan_ship: DukkanShip;
  store_legal_templates: StoreLegalTemplates;
  support_contact: SupportContact;
  /* how soon Dukkan's support team usually answers a ticket, in whole hours (1 to 168, a week): the merchant Support
     page says "We usually reply within N hours." */
  support_reply_hours: number;
  commission: CommissionSettings;
  commission_payee: CommissionPayee;
  /* whether merchants can open and print an order's A4 invoice («الفاتورة» on an order, components/InvoiceSheet.tsx
     OrderInvoice). Owner's rule (13 Dec 2026): every option can be switched on and off in Diwan. Starts on. */
  invoice_printing: { on: boolean };
};
export type SettingKey = keyof PlatformSettings;

/* Dukkan once sold domains, with a "domain_prices" setting; it no longer does (every store lives at the site address/<its
   link>), so that key is gone from here. The same goes for "trial_days": Dukkan has no plans and no free trial.
   Removed on 2026-11-16: "shipping_companies" (a list of couriers nothing outside this settings page ever read: a merchant
   names his own delivery partner), and "default_themes" and "seo_defaults", which are now set in the code
   (components/platformDefaults.ts). A row still saved under any of these keys is never read, sent or shown. */
export const SETTING_KEYS: SettingKey[] = ["payment_methods", "dukkan_ship", "store_legal_templates", "support_contact", "support_reply_hours", "commission", "commission_payee", "invoice_printing"];
/* What any visitor's page may read (GET /api/platform/settings): prices, ways to pay and texts every store shows anyway,
   and whether merchants can print an order's invoice.
   The commission and where it is paid are not: a signed-in merchant reads his own on his Wallet (GET /api/wallet), with
   his store's own values. Dukkan's support contact is public on purpose: a suspended merchant reads it without being
   signed in. */
export const PUBLIC_KEYS = ["payment_methods", "dukkan_ship", "store_legal_templates", "support_contact", "support_reply_hours", "invoice_printing"] as const satisfies readonly SettingKey[];
export type PublicKey = (typeof PUBLIC_KEYS)[number];
export type PublicSettings = Pick<PlatformSettings, PublicKey>;

/* The pages every new store starts with, as they were written in the code before Diwan could change them */
const LEGAL_DEFAULTS: StoreLegalTemplates = {
  returns: {
    title: { en: "Return and exchange policy", ar: "سياسة الاستبدال والاسترجاع" },
    body: {
      en: "Return and exchange policy\n\nYou can return or exchange an item within 7 days of receiving it, as long as it is unused and in its original packaging.\n\nTo start a return, contact the store with your order number. Once we receive the item and check it, we refund the amount using the same payment method, or exchange it for another item.\n\nDelivery fees are not refunded unless the item arrived damaged or was not what you ordered.",
      ar: "سياسة الاستبدال والاسترجاع\n\nيمكنك إرجاع المنتج أو استبداله خلال 7 أيام من استلامه، بشرط أن يكون غير مستخدم وفي عبوته الأصلية.\n\nللبدء بطلب الإرجاع، تواصل مع المتجر ومعك رقم الطلب. بعد استلام المنتج وفحصه، نعيد المبلغ بنفس طريقة الدفع أو نستبدله بمنتج آخر.\n\nلا تُسترد رسوم التوصيل إلا إذا وصل المنتج تالفًا أو مختلفًا عمّا طلبته.",
    },
  },
  terms: {
    title: { en: "Terms and conditions", ar: "الأحكام والشروط" },
    body: {
      en: "Terms and conditions\n\nBy using this store and placing an order you agree to these terms.\n\nPrices are shown in Jordanian dinars. We may cancel an order if a product is unavailable or a price was shown by mistake, and in that case you are refunded in full.\n\nAll content on this store, including text, images and logos, belongs to the store and may not be used without permission.\n\nThe store may update these terms from time to time. The version published here is the one that applies.",
      ar: "الأحكام والشروط\n\nباستخدامك هذا المتجر وإتمامك طلبًا فإنك توافق على هذه الأحكام.\n\nتُعرض الأسعار بالدينار الأردني. يحق للمتجر إلغاء الطلب إذا كان المنتج غير متوفر أو عُرض بسعر خاطئ، وفي هذه الحالة يُعاد إليك المبلغ كاملًا.\n\nجميع محتويات المتجر، بما في ذلك النصوص والصور والشعارات، ملك للمتجر ولا يجوز استخدامها دون إذن.\n\nقد يحدّث المتجر هذه الأحكام من وقت لآخر، والنسخة المنشورة هنا هي المعتمدة.",
    },
  },
  privacy: {
    title: { en: "Privacy policy", ar: "سياسة الخصوصية" },
    body: {
      en: "Privacy policy\n\nWe collect only what we need to process your order: your name, phone number, email and delivery address.\n\nWe use this information to prepare and deliver your order and to contact you about it. We do not sell your personal information.\n\nYou can ask us to see, correct or delete your information at any time by contacting the store.",
      ar: "سياسة الخصوصية\n\nنجمع فقط ما نحتاجه لإتمام طلبك: اسمك ورقم جوالك وبريدك الإلكتروني وعنوان التوصيل.\n\nنستخدم هذه المعلومات لتجهيز طلبك وتوصيله والتواصل معك بشأنه. ولا نبيع بياناتك الشخصية.\n\nيمكنك في أي وقت أن تطلب الاطلاع على بياناتك أو تصحيحها أو حذفها بالتواصل مع المتجر.",
    },
  },
};

/** Used while a setting has never been saved: what the pages did before Diwan could change it, so nothing moves until staff
    save something */
export const SETTING_DEFAULTS: PlatformSettings = {
  payment_methods: {
    /* the store checkout offers cash, CliQ and card, and the theme checkout card and CliQ */
    cod: { on: true, note: { en: "", ar: "" } },
    cliq: { on: true, note: { en: "", ar: "" } },
    card: { on: true, note: { en: "", ar: "" } },
  },
  dukkan_ship: {
    price: 3,
    cities: [
      { en: "Irbid", ar: "إربد" },
      { en: "Amman", ar: "عمّان" },
      { en: "Salt", ar: "السلط" },
    ],
    policy: { en: "Billed per order. No monthly fee and no contract.", ar: "تُحتسب لكل طلب. بلا اشتراك شهري ولا عقود." },
    features: [
      { en: "Pickup from your address", ar: "استلام من عنوانك" },
      { en: "Tracking for every order", ar: "تتبّع لكل طلب" },
      { en: "Flat price, no contracts", ar: "سعر ثابت بلا عقود" },
    ],
    levels: LEVEL_DEFAULTS,
  },
  store_legal_templates: LEGAL_DEFAULTS,
  /* the email the website gave before; no phone or WhatsApp until staff write a real one (the old +962 6 000 0000 was a placeholder) */
  support_contact: { phone: "", whatsapp: "", email: "hello@dukkan.store" },
  support_reply_hours: 2,
  /* SAMPLE values, not decided (owner, 12 Dec 2026): 2.5%, 72 hours to pay, 7 days' grace; Silver at 20 delivered
     orders (it opens CliQ), Gold at 75, Black at 100 */
  commission: { rateBp: 250, payHours: 72, graceDays: 7, silver: 20, gold: 75, black: 100 },
  /* SAMPLE account details, not a real account: staff write the real ones in Diwan before launch */
  commission_payee: {
    cliqAlias: "DUKKAN",
    cliqName: "DUKAN LLC",
    bank: { en: "Arab Bank", ar: "البنك العربي" },
    accountName: "DUKAN LLC",
    iban: "JO00 0000 0000 0000 0000 0000 0000 00",
  },
  /* SAMPLE starting value (owner, 13 Dec 2026): on */
  invoice_printing: { on: true },
};

/* The info pages a store starts with, from the legal pages' text (Diwan's templates): the return policy, the terms and the
   privacy policy, ids 1 to 3. Their "created" times are fixed, so the same starting page made in two places (a browser,
   or the copy the server keeps for a store when it goes live: server/legalPages.ts) counts as one page when the lists are
   merged (components/listMerge.ts sameMaking), not as two. */
const STARTER_MADE = Date.UTC(2026, 0, 1);
export function starterLegalPages(t: StoreLegalTemplates) {
  const list = [
    { type: 1 as const, page: t.returns },
    { type: 2 as const, page: t.terms },
    { type: 2 as const, page: t.privacy },
  ];
  return list.map(({ type, page }, i) => ({ id: i + 1, type, published: true, footer: true, title: { ...page.title }, content: { ...page.body }, created: STARTER_MADE - i * 1000 }));
}
/* Until 23 Nov 2026 (PR #21) the starting pages took the time the list was first made as their "created" time, and a
   new page could take a deleted page's id (so a page the merchant added could have id 3). A page with id 1 to 3 made
   after that is a starting page only when it carries the fixed time; one made before it can't be told apart, so it
   still counts (as it did). */
const FIXED_STARTERS_SINCE = Date.UTC(2026, 10, 23, 18, 30);
/** Which legal template a starting page (ids 1 to 3, of the matching type, made as a starting page: its "created" time)
    came from, or null for any other page. A page the merchant added himself never gets the template's text. */
export function legalTemplateOf(page: { id: number; type: number; created: number }): LegalPage | null {
  const i = page.id - 1;
  const k = (["returns", "terms", "privacy"] as const)[i];
  if (!k || page.type !== (k === "returns" ? 1 : 2)) return null;
  return page.created === STARTER_MADE - i * 1000 || page.created < FIXED_STARTERS_SINCE ? k : null;
}

export const LIMITS = {
  city: 40, note: 200,
  shipPrice: 100, shipCities: 30, shipTime: 60, shipPolicy: 200, shipFeatures: 8, shipFeature: 80, legalTitle: 80, legalBody: 6000,
  supportNumber: 20, supportEmail: 120,
  replyHoursMin: 1, replyHoursMax: 168,
  /* the commission: at most 50% (5000 hundredths of a percent), 1 hour to 30 days to pay, up to 90 days' grace, and a
     card at most 100,000 delivered orders away */
  rateBpMax: 5000, payHoursMin: 1, payHoursMax: 720, graceDaysMax: 90, levelMax: 100_000,
  payeeLine: 80, cliqAlias: 40, iban: 42,
};

/** A whole number from `min` to `max`, typed or sent as a number (Arabic digits too), or null */
export function wholeIn(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\s*\d{1,9}\s*$/.test(latin(v)) ? Number(latin(v)) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** A commission rate typed as a percent ("2.5", "2,5", "٢٫٥": at most two decimals) in hundredths of a percent (250), or null */
export function rateBpOf(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? wholeIn(Math.round(v * 100), 0, LIMITS.rateBpMax) : null;
  if (typeof v !== "string") return null;
  const t = latin(v).trim().replace(/[٫,]/g, ".");
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  return wholeIn(Math.round(Number(t) * 100), 0, LIMITS.rateBpMax);
}

/** The three card thresholds in order (Silver below Gold below Black), or null */
export function okLevels(silver: number, gold: number, black: number): boolean {
  return silver >= 1 && silver < gold && gold < black && black <= LIMITS.levelMax;
}

/** An IBAN as staff write it: letters, digits and spaces, 15 to 34 letters and digits; kept as written (upper case) */
export function okIban(v: string): boolean {
  const t = v.replace(/\s+/g, "");
  return /^[A-Za-z]{2}\d{2}[A-Za-z0-9]{11,30}$/.test(t);
}

/** A support phone or WhatsApp number as staff write it: empty, or 8 to 15 digits with only spaces, dashes, brackets and
    a leading + around them. Kept as written, so it shows the way staff spaced it. */
export function okSupportNumber(v: string): boolean {
  const t = latin(v).trim();
  if (!t) return true;
  const digits = t.replace(/\D/g, "").length;
  return /^\+?[\d\s\-()]+$/.test(t) && digits >= 8 && digits <= 15;
}

/** A support email: empty, or one that looks like an address */
export const okSupportEmail = (v: string): boolean => !v.trim() || !!cleanEmail(v);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/* English and Arabic of one line, both written (null when either is missing) */
function biLine(v: unknown, max: number): Bi | null {
  if (!isObj(v)) return null;
  const en = cleanLine(v.en, max);
  const ar = cleanLine(v.ar, max);
  return visibleLength(en) && visibleLength(ar) ? { en, ar } : null;
}

/* A list of English and Arabic lines: null when one of them is half written or there are too many */
function biList(v: unknown, maxItems: number, max: number): Bi[] | null {
  if (!Array.isArray(v) || v.length > maxItems) return null;
  const out: Bi[] = [];
  for (const x of v) {
    const b = biLine(x, max);
    if (!b) return null;
    if (!out.some((y) => y.en.toLowerCase() === b.en.toLowerCase())) out.push(b);
  }
  return out;
}

/* One faster speed as saved: switched on or off, its price, its time in both languages, and its cities (English names of
   Dukkan Ship's own `served` cities; null: all of them). A city Dukkan Ship no longer serves is dropped, never refused:
   the Cities card saves the list on its own, and taking a city off must not stop that save. null: unusable. */
function speedOf(v: unknown, served: Bi[]): ShipSpeed | null {
  if (!isObj(v) || typeof v.on !== "boolean") return null;
  const p = cleanMoney(typeof v.price === "number" ? String(v.price) : v.price, LIMITS.shipPrice);
  const time = biLine(v.time, LIMITS.shipTime);
  if (p === "" || !time) return null;
  if (v.cities !== null && !Array.isArray(v.cities)) return null;
  const cities = Array.isArray(v.cities) ? served.filter((c) => (v.cities as unknown[]).some((x) => x === c.en || x === c.ar)).map((c) => c.en) : null;
  return { on: v.on, price: Number(p), time, cities };
}

/* The delivery speeds of a dukkan_ship value. Saved before speeds existed (no `levels`): the sample ones, so an older
   setting still reads and nothing a store offers changes (a merchant offers only standard until he picks more). */
function levelsOf(v: unknown, served: Bi[]): ShipLevels | null {
  if (v === undefined) return { ...LEVEL_DEFAULTS, express: { ...LEVEL_DEFAULTS.express }, sameDay: { ...LEVEL_DEFAULTS.sameDay, cities: speedOf(LEVEL_DEFAULTS.sameDay, served)?.cities ?? [] } };
  if (!isObj(v) || typeof v.on !== "boolean" || !isObj(v.standard) || !isObj(v.sameDay)) return null;
  const time = biLine(v.standard.time, LIMITS.shipTime);
  const express = speedOf(v.express, served);
  const sameDay = speedOf(v.sameDay, served);
  /* a whole hour from 1 am to 11 pm (0 would mean never) */
  const cutoff = wholeIn(v.sameDay.cutoff, 1, 23);
  if (!time || !express || !sameDay || cutoff === null) return null;
  return { on: v.on, standard: { time }, express, sameDay: { ...sameDay, cutoff } };
}

/* A checkout note: { en, ar }, each one optional. Before 2026-11-17 it was one plain string; such a saved note still reads,
   put in the box of the language it is written in (Arabic letters: Arabic), so nothing staff wrote is lost and the page
   shows it in both languages until staff write the other one. */
function payNoteOf(v: unknown): Bi {
  if (typeof v === "string") {
    const t = cleanLine(v, LIMITS.note);
    return /[؀-ۿ]/.test(t) ? { en: "", ar: t } : { en: t, ar: "" };
  }
  if (!isObj(v)) return { en: "", ar: "" };
  return { en: cleanLine(v.en ?? "", LIMITS.note), ar: cleanLine(v.ar ?? "", LIMITS.note) };
}

/** Checks one setting against its rules (null when the value can't be used) */
export function cleanSetting(key: SettingKey, v: unknown): PlatformSettings[SettingKey] | null {
  switch (key) {
    case "payment_methods": {
      if (!isObj(v)) return null;
      const out = {} as PaymentMethods;
      for (const m of PAY_METHODS) {
        const x = v[m];
        if (!isObj(x) || typeof x.on !== "boolean") return null;
        out[m] = { on: x.on, note: payNoteOf(x.note) };
      }
      return out;
    }

    case "dukkan_ship": {
      if (!isObj(v)) return null;
      const p = cleanMoney(typeof v.price === "number" ? String(v.price) : v.price, LIMITS.shipPrice);
      const cities = biList(v.cities, LIMITS.shipCities, LIMITS.city);
      const features = biList(v.features, LIMITS.shipFeatures, LIMITS.shipFeature);
      /* a pickup city has to be offered, or no store could choose Dukkan Ship */
      if (p === "" || !cities?.length || !features || !isObj(v.policy)) return null;
      const levels = levelsOf(v.levels, cities);
      if (!levels) return null;
      return { price: Number(p), cities, features, policy: { en: cleanLine(v.policy.en, LIMITS.shipPolicy), ar: cleanLine(v.policy.ar, LIMITS.shipPolicy) }, levels };
    }

    case "store_legal_templates": {
      if (!isObj(v)) return null;
      const out = {} as StoreLegalTemplates;
      for (const k of LEGAL_PAGES) {
        const x = v[k];
        if (!isObj(x)) return null;
        const title = biLine(x.title, LIMITS.legalTitle);
        if (!title || !isObj(x.body)) return null;
        const body = { en: cleanLines(x.body.en, LIMITS.legalBody), ar: cleanLines(x.body.ar, LIMITS.legalBody) };
        if (visibleLength(body.en) < 3 || visibleLength(body.ar) < 3) return null;
        out[k] = { title, body };
      }
      return out;
    }

    case "support_contact": {
      if (!isObj(v)) return null;
      /* a number with letters in it or a half-written email is refused, never saved cut down to something else */
      const line = (x: unknown, max: number) => (typeof x === "string" && x.trim().length > max ? null : cleanLine(latin(typeof x === "string" ? x : ""), max));
      const phone = line(v.phone, LIMITS.supportNumber);
      const whatsapp = line(v.whatsapp, LIMITS.supportNumber);
      const email = line(v.email, LIMITS.supportEmail);
      if (phone === null || whatsapp === null || email === null) return null;
      if (!okSupportNumber(phone) || !okSupportNumber(whatsapp) || !okSupportEmail(email)) return null;
      return { phone, whatsapp, email: email ? cleanEmail(email) : "" };
    }

    case "support_reply_hours": {
      /* a whole number of hours, 1 to 168 (written in Arabic digits too); anything else is refused, never rounded */
      const n = typeof v === "number" ? v : typeof v === "string" && /^\s*\d{1,3}\s*$/.test(latin(v)) ? Number(latin(v)) : NaN;
      return Number.isInteger(n) && n >= LIMITS.replyHoursMin && n <= LIMITS.replyHoursMax ? n : null;
    }

    case "commission": {
      /* each a whole number in its range (the rate in hundredths of a percent), the cards in order; anything else is
         refused, never rounded or cut */
      if (!isObj(v)) return null;
      const rateBp = wholeIn(v.rateBp, 0, LIMITS.rateBpMax);
      const payHours = wholeIn(v.payHours, LIMITS.payHoursMin, LIMITS.payHoursMax);
      const graceDays = wholeIn(v.graceDays, 0, LIMITS.graceDaysMax);
      const silver = wholeIn(v.silver, 1, LIMITS.levelMax);
      const gold = wholeIn(v.gold, 1, LIMITS.levelMax);
      const black = wholeIn(v.black, 1, LIMITS.levelMax);
      if (rateBp === null || payHours === null || graceDays === null || silver === null || gold === null || black === null) return null;
      if (!okLevels(silver, gold, black)) return null;
      return { rateBp, payHours, graceDays, silver, gold, black };
    }

    case "commission_payee": {
      /* every line written (the slip shows each one), the IBAN in its shape; too long is refused, never cut */
      if (!isObj(v) || !isObj(v.bank)) return null;
      const line = (x: unknown, max: number) => (typeof x === "string" && x.trim() && x.replace(/\s+/g, " ").trim().length <= max ? cleanLine(x, max) : null);
      const cliqAlias = line(v.cliqAlias, LIMITS.cliqAlias);
      const cliqName = line(v.cliqName, LIMITS.payeeLine);
      const accountName = line(v.accountName, LIMITS.payeeLine);
      const bankEn = line(v.bank.en, LIMITS.payeeLine);
      const bankAr = line(v.bank.ar, LIMITS.payeeLine);
      const iban = line(typeof v.iban === "string" ? latin(v.iban).toUpperCase() : v.iban, LIMITS.iban);
      if (!cliqAlias || !cliqName || !accountName || !bankEn || !bankAr || !iban || !okIban(iban)) return null;
      return { cliqAlias, cliqName, bank: { en: bankEn, ar: bankAr }, accountName, iban };
    }

    case "invoice_printing":
      return isObj(v) && typeof v.on === "boolean" ? { on: v.on } : null;
  }
  return null;
}
