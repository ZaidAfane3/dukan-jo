import type { Lang } from "./content";
import { hereValue, setHereValues } from "./pageStorage";
import { maskEmail } from "./safeEmail";
import { headerWithLanguage } from "./storeEnglish";
import { demoConfig, perfumeStore } from "./storefront/demoStores";
import type { VisitSource, VisitStats } from "./visitStats";
import { FREE_DELIVERY_OFFER } from "./records";
import { merchantPlan, PLANS_DEFAULT, type MerchantPlan } from "./plans";
import { jordanDayKey, jordanHour, jordanParts } from "./jordanTime";
import { cartRangeStart, ratePercent } from "./storeNumbers";
import { returnAmount, type ReturnReason, type ReturnState, type StoreReturns } from "./returnRules";
import type { MerchantReturn } from "@/server/returns";
import { roundFils, keptMoney } from "./moneyText";

/* Everything the platform tour shows: a made-up perfume store with made-up products, orders,
   customers and coupons. Nothing here belongs to a real store, person or phone number. */

/* Raise this whenever the demo's data changes: a tab that holds an older copy then loads the new one by itself */
export const DEMO_SEED_VERSION = 29;

const DAY = 86_400_000;
const HOUR = 3_600_000;
const bi = (lang: Lang, en: string, ar: string) => (lang === "ar" ? ar : en);

/** A repeatable random series (the same tour every time, in both languages) */
function series(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- the tour's abandoned carts (Marketing > Abandoned carts, and the sums the home page and Reports show) ---------- */

/** One abandoned cart of the tour, as components/AbandonedCarts.tsx shows it: who, where, what, when it was left (ms),
    how many reminders it got, and whether the customer came back and ordered */
export type TourCart = { id: string; name: string; city: string; lines: { name: string; qty: number; image: string; price: number }[]; total: number; at: number; sent: number; back: boolean };
export const TOUR_CARTS_KEY = "seen-tour-carts";

/** The tour's own courier (Delivery: what "I have my own courier" shows, filled in, when the visitor switches to it) */
export type TourCourier = { kind: number; name: string; phone: string; fee: number; cities: string[] };
export const TOUR_COURIER_KEY = "seen-tour-courier";

/** The tour's sign-ups (Customer notifications: the newsletter and back-in-stock numbers, counts only) */
export const TOUR_SIGNUPS_KEY = "seen-tour-signups";
/* the tour's return requests (components/OrderReturns.tsx) and their settings, kept in this tab */
export type TourReturns = { settings: StoreReturns & { on: boolean }; list: MerchantReturn[] };
export const TOUR_RETURNS_KEY = "seen-tour-returns";

/** The tour's data (pageStorage.ts Tour), its store written as the server keeps one. Names follow the language chosen. */
export function demoSeed(lang: Lang): { values: Record<string, string>; local: Record<string, string>; tab: Record<string, string> } {
  const now = Date.now();
  const L = (en: string, ar: string) => bi(lang, en, ar);
  const ar = lang === "ar";

  const setup = {
    name: L("Perfume Store", "متجر عطور"),
    description: L("Fine fragrances and body mists, made in small batches.", "عطور راقية ومعطّرات جسم، تُصنع بكميات صغيرة."),
    color: perfumeStore.color,
    phone: "70 000 0000",
    slug: "your-store",
    logo: perfumeStore.logo,
    done: [true, true, true, true, true, true],
    pickup: true,
    /* The ways to pay it takes, as a running store chose them: CliQ and cash on delivery. Card is not a way to pay on
       Bastah yet, so the pages show it as they do for every store (greyed in the settings, "coming soon" at checkout). */
    pays: ["cliq", "cash"],
    product: null,
    /* Bastah Ship from Amman, with next-day delivery offered too and a standing note for its courier */
    shipping: {
      mode: "seen",
      kind: 0,
      name: L("Bastah Ship", "شحن بسطة"),
      phone: "",
      city: "Amman",
      address: L("University Street, building 12", "شارع الجامعة، مبنى 12"),
      courierNote: L("Side door of the building. Please call 10 minutes before you arrive.", "الباب الجانبي للمبنى. يرجى الاتصال قبل الوصول بعشر دقائق."),
    },
  };

  const storeBrand: [string, string] = ["Perfume Store", "متجر عطور"];
  const atelier: [string, string] = ["Noir Atelier", "نوار أتيليه"];
  const ward: [string, string] = ["Maison Ward", "ميزون ورد"];
  const amber: [string, string] = ["Oud & Amber", "عود وعنبر"];
  const xanat: [string, string] = ["Xanat", "زانات"];

  const perfumes: [string, string] = ["Perfumes", "عطور"];
  const women: [string, string] = ["For her", "لها"];
  const men: [string, string] = ["For him", "له"];
  const oils: [string, string] = ["Oils", "دهون"];
  const mists: [string, string] = ["Body mists", "معطّرات جسم"];
  const gifts: [string, string] = ["Gifts", "هدايا"];
  const clothing: [string, string] = ["Clothing", "ملابس"];

  type Extra = {
    sale?: number; featured?: boolean; hidden?: boolean; lowAt?: number; description?: [string, string]; photo?: string; notes?: [string, string]; badge?: [string, string]; focus?: [number, number];
    /* the day it was added (days ago): orders before it never have it */
    since: number;
    more?: [string, string][];
    kind?: "clothing";
    sizes?: { name: string; quantity: number }[];
    colours?: { id: string; ar: string; en: string; hex: string; images?: string[]; quantity?: number; sizes?: Record<string, number> }[];
    colourPics?: boolean;
  };
  const p = (id: number, name: [string, string], category: [string, string], brand: [string, string], price: number, cost: number, quantity: number, extra: Extra) => ({
    id,
    name: L(...name),
    /* the sample store is in both languages: the other one's name and description too (components/productWords.ts) */
    ...(ar ? { nameEn: name[0] } : { nameAr: name[1] }),
    ...(extra.description ? (ar ? { descriptionEn: extra.description[0] } : { descriptionAr: extra.description[1] }) : {}),
    ...(extra.notes ? (ar ? { notesEn: extra.notes[0] } : { notesAr: extra.notes[1] }) : {}),
    ...(extra.badge ? (ar ? { badgeEn: extra.badge[0] } : { badgeAr: extra.badge[1] }) : {}),
    price,
    sale: extra.sale ?? null,
    cost,
    /* a sample code (SKU) for each product, as a merchant might keep them */
    sku: `PF-${String(id).padStart(3, "0")}`,
    category: L(...category),
    categories: [category, ...(extra.more ?? [])].map((c) => L(...c)),
    brand: L(...brand),
    description: extra.description ? L(...extra.description) : "",
    notes: extra.notes ? L(...extra.notes) : "",
    badge: extra.badge ? L(...extra.badge) : "",
    focus: extra.focus ? { x: extra.focus[0], y: extra.focus[1] } : undefined,
    quantity,
    hidden: extra.hidden ?? false,
    featured: extra.featured ?? false,
    shipping: true,
    lowAt: extra.lowAt ?? 5,
    restockMin: 15,
    restockPct: 100,
    created: now - extra.since * DAY,
    /* Photos of the demo store (files in /public/demo/perfume); products without one show the colored tile */
    images: extra.photo ? [extra.photo] : [],
    ...(extra.kind ? { kind: extra.kind } : {}),
    ...(extra.sizes ? { sizes: extra.sizes } : {}),
    ...(extra.colours ? { colours: extra.colours } : {}),
    ...(extra.colourPics ? { colourPics: true } : {}),
  });

  /* the gift set comes in two boxes, and the store's own hoodie in sizes and colours (pictures from /public/demo/lamma) */
  const boxes = [
    { id: "gold", ar: "علبة ذهبية", en: "Gold box", hex: "#c9a24a", quantity: 7 },
    { id: "black", ar: "علبة سوداء", en: "Black box", hex: "#1f1b24", quantity: 5 },
  ];
  const hoodie = [
    { id: "grey", ar: "رمادي", en: "Grey", hex: "#9b9aa0", images: ["/demo/lamma/hoodie-grey.jpg"], sizes: { S: 3, M: 6, L: 4, XL: 2 } },
    { id: "peach", ar: "خوخي", en: "Peach", hex: "#f2b8a0", images: ["/demo/lamma/hoodie-peach.jpg"], sizes: { S: 2, M: 0, L: 3, XL: 1 } },
    { id: "sage", ar: "زيتي فاتح", en: "Sage", hex: "#a9b8a0", images: ["/demo/lamma/hoodie-sage.jpg"], sizes: { S: 4, M: 5, L: 0, XL: 0 } },
  ];

  /* Every product has a photo. Where the bottle shows a name, the product carries it; the rest are named freely. */
  const products = [
    p(12, ["Signature Hoodie", "هودي المتجر"], clothing, storeBrand, 32, 14, 0, { since: 55, photo: "/demo/lamma/hoodie-grey.jpg", kind: "clothing", sizes: [{ name: "S", quantity: 9 }, { name: "M", quantity: 11 }, { name: "L", quantity: 7 }, { name: "XL", quantity: 3 }], colours: hoodie, colourPics: true, badge: ["New", "جديد"], description: ["Soft cotton hoodie with the store's logo, lightly scented with Rose Garden.", "هودي قطني ناعم بشعار المتجر، معطّر خفيفًا بعطر حديقة الورد."] }),
    p(10, ["Peach Body Mist", "معطّر جسم بالخوخ"], mists, storeBrand, 14, 5, 47, { since: 120, photo: "/demo/perfume/p10.jpg", focus: [50, 45], more: [women], notes: ["peach · rose · musk", "خوخ · ورد · مسك"], badge: ["New", "جديد"] }),
    p(8, ["Rose Oil 12ml", "دهن الورد 12 مل"], oils, ward, 18, 7, 0, { since: 300, photo: "/demo/perfume/p8.jpg", focus: [45, 50], more: [women], notes: ["rose · green leaves", "ورد · أوراق خضراء"] }),
    p(2, ["Noir Blanc 30ml", "نوار بلان 30 مل"], perfumes, atelier, 29, 12, 40, { since: 380, sale: 23, photo: "/demo/perfume/p2.jpg", focus: [50, 32], more: [women], notes: ["vanilla · tonka · musk", "فانيلا · تونكا · مسك"] }),
    p(11, ["Xanat Trio Gift Set", "طقم زانات الثلاثي"], gifts, xanat, 58, 26, 12, { since: 200, sale: 49, photo: "/demo/perfume/p11.jpg", focus: [50, 38], more: [perfumes], colours: boxes, notes: ["oud · amber · fresh", "عود · عنبر · منعش"], badge: ["Gift", "هدية"] }),
    p(7, ["Myst Oud 50ml", "مست عود 50 مل"], perfumes, amber, 56, 25, 4, { since: 360, sale: 49, photo: "/demo/perfume/p7.jpg", focus: [50, 58], more: [men], lowAt: 5, notes: ["oud · citrus · smoke", "عود · حمضيات · دخان"] }),
    p(1, ["Rose Garden 50ml", "حديقة الورد 50 مل"], perfumes, ward, 48, 22, 24, { since: 760, photo: "/demo/perfume/p1.jpg", focus: [50, 45], featured: true, more: [women], notes: ["rose · musk · incense", "ورد · مسك · بخور"], badge: ["Best seller", "الأكثر مبيعًا"], description: ["A soft rose with a fresh green heart.", "ورد ناعم بقلب أخضر منعش."] }),
    p(3, ["Cuir Curcuma 50ml", "كوير كركوما 50 مل"], perfumes, atelier, 62, 28, 3, { since: 760, photo: "/demo/perfume/p3.jpg", focus: [55, 55], featured: true, more: [men], lowAt: 5, notes: ["leather · saffron · amber", "جلد · زعفران · عنبر"], badge: ["Best seller", "الأكثر مبيعًا"], description: ["Warm leather with a golden spice trail.", "جلد دافئ بأثر توابل ذهبي."] }),
    p(4, ["Golden Leather 100ml", "جولدن ليذر 100 مل"], perfumes, amber, 74, 34, 18, { since: 760, photo: "/demo/perfume/p4.jpg", focus: [40, 50], featured: true, more: [men, gifts], notes: ["leather · amber · gift box", "جلد · عنبر · علبة هدية"] }),
    p(6, ["Black Piano 50ml", "بلاك بيانو 50 مل"], perfumes, atelier, 44, 19, 31, { since: 760, photo: "/demo/perfume/p6.jpg", focus: [50, 42], featured: true, more: [men], notes: ["woods · spice · musk", "خشب · توابل · مسك"] }),
  ];
  const sinceOf: Record<number, number> = { 12: 55, 10: 120, 8: 300, 2: 380, 11: 200, 7: 360, 1: 760, 3: 760, 4: 760, 6: 760 };

  /* ---------- customers: some come back again and again ---------- */
  const people: [string, string][] = [
    ["Lina M.", "لينا م."], ["Hamza K.", "حمزة ك."], ["Rana T.", "رنا ط."], ["Omar S.", "عمر س."], ["Dina A.", "دينا أ."], ["Yazan H.", "يزن ح."],
    ["Sara L.", "سارة ل."], ["Majd O.", "مجد ع."], ["Hala B.", "هالة ب."], ["Tariq W.", "طارق و."], ["Noor S.", "نور س."], ["Fadi N.", "فادي ن."],
    ["Leen Q.", "لين ق."], ["Saif R.", "سيف ر."], ["Jana F.", "جنى ف."], ["Kareem D.", "كريم د."], ["Mais J.", "ميس ج."], ["Ahmad Z.", "أحمد ز."],
    ["Tala Y.", "تالا ي."], ["Basel M.", "باسل م."], ["Reem H.", "ريم ح."], ["Anas T.", "أنس ت."], ["Haya K.", "هيا ك."], ["Laith A.", "ليث أ."],
    ["Ruba S.", "ربى س."], ["Mohammad E.", "محمد إ."], ["Nadine G.", "نادين غ."], ["Qais B.", "قيس ب."], ["Shahd N.", "شهد ن."], ["Wael F.", "وائل ف."],
  ];
  const mails = ["lina.m", "hamza.k", "rana.t", "omar.s", "dina.a", "yazan.h", "sara.l", "majd.o", "hala.b", "tariq.w", "noor.s", "fadi.n", "leen.q", "saif.r", "jana.f", "kareem.d", "mais.j", "ahmad.z", "tala.y", "basel.m", "reem.h", "anas.t", "haya.k", "laith.a", "ruba.s", "mohammad.e", "nadine.g", "qais.b", "shahd.n", "wael.f"];
  const cities: [string, string][] = [["Amman", "عمّان"], ["Zarqa", "الزرقاء"], ["Irbid", "إربد"], ["Salt", "السلط"], ["Madaba", "مادبا"], ["Aqaba", "العقبة"], ["Jerash", "جرش"]];
  /* each customer's city: most in Amman */
  const homeOf = [0, 0, 2, 1, 0, 3, 0, 0, 4, 1, 0, 2, 0, 5, 0, 1, 0, 6, 0, 2, 0, 0, 3, 1, 0, 2, 0, 4, 0, 0];
  /* new customers keep arriving over the two years (Reports > New customers has some in every period): more names, made
     from first names and initials none of the ones above use, each name once */
  const firsts: [string, string][] = [
    ["Ali", "علي"], ["Zaina", "زينة"], ["Khaled", "خالد"], ["Rawan", "روان"], ["Hussam", "حسام"], ["Aseel", "أسيل"], ["Yousef", "يوسف"], ["Dana", "دانا"],
    ["Mahmoud", "محمود"], ["Lama", "لمى"], ["Ibrahim", "إبراهيم"], ["Farah", "فرح"], ["Osama", "أسامة"], ["Raghad", "رغد"], ["Tamer", "تامر"], ["Hiba", "هبة"],
    ["Suhaib", "صهيب"], ["Abeer", "عبير"], ["Ammar", "عمار"], ["Rahaf", "رهف"], ["Bilal", "بلال"], ["Ghadeer", "غدير"], ["Mustafa", "مصطفى"], ["Yara", "يارا"], ["Hadi", "هادي"],
  ];
  const initials: [string, string][] = [["A", "أ"], ["B", "ب"], ["D", "د"], ["H", "ح"], ["J", "ج"], ["K", "ك"], ["M", "م"], ["N", "ن"], ["R", "ر"], ["S", "س"], ["T", "ت"], ["Z", "ز"], ["F", "ف"], ["Q", "ق"]];
  for (let j = 0; j < 140; j++) {
    const f = firsts[j % firsts.length];
    const ini = initials[(j * 3 + Math.floor(j / firsts.length) * 6) % initials.length];
    people.push([`${f[0]} ${ini[0]}.`, `${f[1]} ${ini[1]}.`]);
    mails.push(`${f[0].toLowerCase()}.${ini[0].toLowerCase()}${j + 1}`);
    homeOf.push([0, 0, 1, 0, 2, 0, 3, 0, 4, 5, 0, 6][j % 12]);
  }
  const streets: [string, string][] = [
    ["Mecca Street", "شارع مكة"], ["Al-Madina Al-Munawwara Street", "شارع المدينة المنورة"], ["Wasfi Al-Tal Street", "شارع وصفي التل"],
    ["Al-Jamaa Street", "شارع الجامعة"], ["King Abdullah II Street", "شارع الملك عبدالله الثاني"], ["Al-Hashemi Street", "شارع الهاشمي"],
  ];
  /* Not real numbers: the prefix 070 is not used in Jordan */
  const phoneOf = (i: number) => `070 000 ${String(1100 + i * 7).padStart(4, "0")}`;
  /* a store order's email comes masked, with the server's fingerprint of the address beside it (records.ts emailKey) */
  const keyOf = (i: number) => ((i + 1) * 2654435761 >>> 0).toString(16).padStart(8, "0") + ((i + 7) * 40503 >>> 0).toString(16).padStart(8, "0");

  /* ---------- the orders: about a year of them, most in the last three months ---------- */
  const rnd = series(20261218);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
  /* how often each product is bought */
  const weights: [number, number][] = [[10, 7], [2, 6], [1, 6], [6, 4], [7, 3], [3, 3], [4, 2], [8, 3], [11, 3], [12, 3]];
  const weightSum = weights.reduce((n, [, w]) => n + w, 0);
  const pickProduct = (daysAgo: number) => {
    for (let tries = 0; tries < 20; tries++) {
      let r = rnd() * weightSum;
      for (const [id, w] of weights) {
        r -= w;
        if (r <= 0) {
          if (sinceOf[id] >= daysAgo) return id;
          break;
        }
      }
    }
    return 1;
  };
  /* customers 0 to 7 are regulars; the others order for the first time as the months go by (the next one not met yet),
     and some of them come back */
  const met: number[] = [];
  let nextNew = 8;
  const pickCustomer = () => {
    if (rnd() < 0.4) return Math.floor(rnd() * 8);
    if ((met.length && rnd() < 0.45) || nextNew >= people.length) return met.length ? pick(met) : Math.floor(rnd() * 8);
    met.push(nextNew);
    return nextNew++;
  };

  /* each line keeps its product's cost price and SKU when sold (components/reportFacts.ts lineFacts; the made-up store
     is not registered for sales tax, so no VAT rate) */
  type Line = { id: number; name: string; qty: number; price: number; image?: string; size?: string; colour?: { id: string; ar: string; en: string; hex: string }; cost?: number; sku?: string; took?: number };
  const lineOf = (id: number, qty: number): Line => {
    const pr = products.find((x) => x.id === id) ?? products[0];
    const line: Line = { id, name: pr.name, qty, price: pr.sale ?? pr.price, image: pr.images[0], cost: pr.cost, sku: pr.sku };
    if (id === 12) {
      const c = pick(hoodie);
      line.colour = { id: c.id, ar: c.ar, en: c.en, hex: c.hex };
      line.size = pick(["S", "M", "M", "L", "L", "XL"]);
      line.image = c.images[0];
    }
    if (id === 11) {
      const c = pick(boxes);
      line.colour = { id: c.id, ar: c.ar, en: c.en, hex: c.hex };
    }
    return line;
  };

  type Status = "pending" | "processing" | "shipping" | "delivered" | "cancelled" | "refunded";
  type Plan = { at: number; status?: Status; channel?: 0 | 1; ship?: "dukkan" | "own" | "pickup" | "none"; express?: boolean; who?: number; lines?: [number, number][]; done?: number };
  const plans: Plan[] = [
    /* the orders still on their way, newest first: on the board */
    { at: now - 0.3 * HOUR, status: "pending", channel: 1, ship: "none", who: 0, lines: [[1, 1]] },
    { at: now - 1.6 * HOUR, status: "pending", channel: 1, ship: "pickup", who: 14, lines: [[10, 2], [8, 1]] },
    { at: now - 5 * HOUR, status: "pending", channel: 0, ship: "own", who: 1, lines: [[2, 1], [10, 1]] },
    { at: now - 20 * HOUR, status: "processing", channel: 1, ship: "dukkan", who: 2, lines: [[3, 1]] },
    { at: now - 26 * HOUR, status: "processing", channel: 1, ship: "none", who: 20, lines: [[12, 1], [10, 1]] },
    { at: now - 30 * HOUR, status: "shipping", channel: 1, ship: "dukkan", express: true, who: 3, lines: [[11, 1]] },
    { at: now - 44 * HOUR, status: "shipping", channel: 0, ship: "own", who: 9, lines: [[4, 1], [1, 1]] },
    { at: now - 50 * HOUR, status: "delivered", channel: 1, ship: "dukkan", who: 4, lines: [[7, 1]], done: now - 20 * HOUR },
    { at: now - 58 * HOUR, status: "delivered", channel: 1, ship: "pickup", who: 6, lines: [[6, 1]], done: now - 40 * HOUR },
    /* a refund in each earlier month too, so the refund rate on Reports has one to compare with */
    { at: now - 41 * DAY, status: "refunded", channel: 1, ship: "dukkan" },
    { at: now - 73 * DAY, status: "refunded", channel: 0, ship: "own" },
  ];
  /* then day by day for two years: about one order a day in the last three months (a little more lately), fewer before,
     so every period of Reports (7 and 30 days, the year) has an earlier one to compare with */
  for (let d = 3; d <= 730; d++) {
    const rate = d <= 90 ? 0.8 + ((90 - d) / 90) * 0.4 : d <= 180 ? 0.45 : d <= 365 ? 0.22 : 0.16;
    const n = Math.floor(rate) + (rnd() < rate % 1 ? 1 : 0);
    for (let k = 0; k < n; k++) plans.push({ at: now - d * DAY - Math.floor(rnd() * 11) * HOUR - Math.floor(rnd() * 60) * 60_000 });
  }

  /* the discounts in the tour (Marketing > Discounts) and when they ran, in days ago */
  const welcome = "WELCOME10";
  const weekend: [string, string] = ["Weekend offer", "عرض نهاية الأسبوع"];
  const used: Record<string, number> = { c1: 0, c2: 0, c3: 0, c4: 0, c6: 0 };
  const bought = new Set<number>();
  plans.sort((a, b) => a.at - b.at);

  const orders = plans.map((pl, i) => {
    const daysAgo = (now - pl.at) / DAY;
    const who = pl.who ?? pickCustomer();
    const channel: 0 | 1 = pl.channel ?? (rnd() < 0.74 ? 1 : 0);
    let lines: Line[];
    if (pl.lines) lines = pl.lines.map(([id, q]) => lineOf(id, q));
    else {
      const count = rnd() < 0.55 ? 1 : rnd() < 0.78 ? 2 : 3;
      const ids = new Set<number>();
      while (ids.size < count) ids.add(pickProduct(daysAgo));
      lines = [...ids].map((id) => lineOf(id, (id === 10 || id === 8) && rnd() < 0.3 ? 2 : 1));
    }
    const sub = roundFils(lines.reduce((n, x) => n + x.price * x.qty, 0));

    /* how it reaches the customer: pickup only from the store's page */
    const ship = pl.ship ?? (channel === 1 && rnd() < 0.16 ? "pickup" : rnd() < 0.72 ? "dukkan" : "own");
    const pickup = ship === "pickup";
    const express = pl.express ?? (ship === "dukkan" && rnd() < 0.12);

    /* its discount: the welcome code on a first order, the weekend offer on bigger weekend orders lately, the gift-week
       code and the autumn code while they ran */
    let discount = 0;
    let names: string[] = [];
    let ids: string[] = [];
    let coupon: { code: string; discount: number } | undefined;
    const weekday = jordanParts(pl.at).wd;
    if (channel === 1 && !bought.has(who) && rnd() < 0.55) {
      discount = roundFils(sub * 0.1);
      names = [welcome];
      ids = ["c1"];
      coupon = { code: welcome, discount };
      used.c1++;
    } else if (channel === 1 && daysAgo < 45 && sub >= 40 && (weekday === 4 || weekday === 5 || weekday === 6) && rnd() < 0.85) {
      discount = roundFils(sub * 0.1);
      names = [L(...weekend)];
      ids = ["c4"];
      used.c4++;
    } else if (channel === 1 && daysAgo > 60 && daysAgo < 150 && sub >= 40 && rnd() < 0.3) {
      discount = 5;
      names = ["GIFT5"];
      ids = ["c3"];
      coupon = { code: "GIFT5", discount };
      used.c3++;
    } else if (channel === 1 && daysAgo > 66 && daysAgo < 96 && rnd() < 0.4) {
      discount = roundFils(sub * 0.15);
      names = ["AUTUMN15"];
      ids = ["c6"];
      coupon = { code: "AUTUMN15", discount };
      used.c6++;
    }
    bought.add(who);

    /* the delivery fee the customer paid: free over 25 JOD (the store's free delivery), Bastah Ship's next day 4 JOD */
    const after = roundFils(sub - discount);
    const delivery = pickup ? 0 : express ? 4 : after >= 25 ? 0 : ship === "own" ? 2.5 : 3;

    /* where it stands: the planned ones as planned; older ones delivered, a few cancelled or refunded */
    const roll = rnd();
    const status: Status = pl.status ?? (roll < 0.04 ? "cancelled" : roll < 0.07 ? "refunded" : "delivered");
    const city = cities[homeOf[who]];
    const street = streets[who % streets.length];
    const pay: "cash" | "cliq" = channel === 1 ? "cash" : rnd() < 0.55 ? "cliq" : "cash";
    const withEmail = channel === 1 && (pickup || rnd() < 0.7);
    const note = rnd() < 0.12 ? L("It's a gift, please don't put the price inside.", "هدية، يرجى عدم وضع السعر داخل الطلب.") : "";
    return {
      id: 0,
      customer: L(...people[who]),
      phone: phoneOf(who),
      ...(withEmail ? { email: maskEmail(`${mails[who]}@gmail.com`), emailKey: keyOf(who) } : {}),
      total: roundFils(after + (channel === 1 ? delivery : 0)),
      items: lines,
      status,
      pay,
      channel,
      ...(channel === 0 ? { source: pick([0, 0, 0, 1, 1, 2, 3]) } : {}),
      fulfil: pickup ? "pickup" : "delivery",
      ...(pickup ? {} : { city: L(...city), address: L(`${street[0]}, building ${3 + (who * 5) % 40}`, `${street[1]}، مبنى ${3 + (who * 5) % 40}`) }),
      ...(note ? { note } : {}),
      ...(discount ? { discount, discountNames: names, discounts: ids } : {}),
      ...(coupon ? { coupon } : {}),
      ...(channel === 1 ? { delivery, feeOpen: false } : {}),
      /* the store's free delivery over 25 (the older automatic offer, no code: records.ts FREE_DELIVERY_OFFER), which he
         still pays the courier for (useStoreOrders.ts tourFacts) */
      ...(channel === 1 && !pickup && !express && delivery === 0 ? { shipNames: [FREE_DELIVERY_OFFER] } : {}),
      ...(ship !== "none" ? { shipBy: ship } : {}),
      ...(status === "delivered" ? { doneAt: pl.done ?? Math.min(now - HOUR, pl.at + (pickup ? 4 * HOUR : (1 + Math.floor(rnd() * 2)) * DAY)) } : {}),
      created: pl.at,
      n: i,
    };
  });
  /* numbered in the order they came in: the first is #1001 */
  orders.forEach((o, i) => (o.id = 1001 + i));
  const newestFirst = orders.map(({ n: _n, ...o }) => o).sort((a, b) => b.created - a.created);
  /* one he deleted: in the archive with his reason, as a deletion leaves it (Orders.tsx remove) */
  const gone = newestFirst.find((o) => o.status === "cancelled" && o.channel === 0) ?? newestFirst.find((o) => o.status === "cancelled");
  const orderList = newestFirst.map((o) => (o === gone ? { ...o, archived: Math.min(now, o.created + 3 * HOUR), deletedWhy: L("I added this order twice by mistake.", "أضفت هذا الطلب مرتين بالخطأ.") } : o));
  const lastNumber = 1000 + orders.length;

  const day = (daysFromNow: number) => jordanDayKey(now + daysFromNow * DAY);
  const coupons = [
    { id: "c1", type: 0, name: L("Welcome offer", "عرض الترحيب"), code: welcome, kind: "percent", value: 10, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: used.c1, active: true, who: "new", oneEach: true, created: now - 740 * DAY },
    { id: "c2", type: 1, name: L("Free delivery", "توصيل مجاني"), code: "FREESHIP", kind: "shipping", value: 0, minOrder: 25, start: "", end: "", limit: 100, validDays: 0, used: 41, active: true, created: now - 300 * DAY },
    { id: "c3", type: 2, name: L("Gift week", "أسبوع الهدايا"), code: "GIFT5", kind: "fixed", value: 5, minOrder: 40, start: "", end: "", limit: 50, validDays: 0, used: used.c3, active: false, created: now - 160 * DAY },
    { id: "c4", type: 0, name: L(...weekend), code: "", method: "auto", dtype: "order", kind: "percent", value: 10, minOrder: 40, start: day(-45), end: "", limit: 0, validDays: 0, used: used.c4, active: true, created: now - 45 * DAY },
    { id: "c5", type: 0, name: L("Oils week", "أسبوع الدهون"), code: "OILS20", dtype: "prod", applies: "cats", cats: [L(...oils)], kind: "percent", value: 20, minOrder: 0, start: day(5), end: day(12), limit: 100, validDays: 0, used: 0, active: true, created: now - 2 * DAY },
    { id: "c6", type: 0, name: L("Autumn sale", "تخفيضات الخريف"), code: "AUTUMN15", kind: "percent", value: 15, minOrder: 0, start: day(-96), end: day(-66), limit: 0, validDays: 0, used: used.c6, active: true, created: now - 100 * DAY },
    { id: "c7", type: 1, dtype: "ship", method: "auto", name: L("Free delivery", "توصيل مجاني"), code: "", kind: "shipping", value: 0, minOrder: 25, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, comb: { prod: true, order: true }, created: now - 400 * DAY },
  ];

  const reminders = [
    { id: 1, name: L("First nudge", "التذكير الأول"), amount: 2, unit: 0, channel: 0, discount: 0, active: true },
    { id: 2, name: L("Last chance", "فرصة أخيرة"), amount: 1, unit: 1, channel: 1, discount: 10, active: true },
  ];
  const repurchase = [
    { id: 1, name: L("Time for a refill", "حان وقت التجديد"), amount: 30, unit: 1, channel: 0, discount: 5, active: true },
    { id: 2, name: L("Body mist top-up", "جدّد معطّر جسمك"), amount: 45, unit: 1, channel: 0, discount: 0, active: false },
  ];

  /* ---------- abandoned carts: each stage has some (left, reminded, came back and ordered) ---------- */
  const cartPlan: { who: number; h: number; lines: [number, number][]; sent: number; back?: true }[] = [
    { who: 21, h: 2, lines: [[1, 1], [10, 1]], sent: 0 },
    { who: 22, h: 7, lines: [[4, 1]], sent: 0 },
    { who: 15, h: 26, lines: [[11, 1], [8, 1]], sent: 1, back: true },
    { who: 23, h: 40, lines: [[6, 1]], sent: 1 },
    { who: 24, h: 75, lines: [[12, 1], [10, 2]], sent: 2 },
    { who: 25, h: 110, lines: [[3, 1]], sent: 0 },
    { who: 26, h: 150, lines: [[2, 2]], sent: 1, back: true },
    { who: 27, h: 230, lines: [[7, 1], [10, 1]], sent: 2 },
    { who: 28, h: 330, lines: [[8, 1]], sent: 0 },
    { who: 29, h: 420, lines: [[4, 1], [1, 1]], sent: 1, back: true },
    { who: 13, h: 560, lines: [[6, 1]], sent: 2 },
  ];
  const carts: TourCart[] = cartPlan.map((c, i) => {
    const lines = c.lines.map(([id, qty]) => {
      const l = lineOf(id, qty);
      return { name: l.name, qty, image: l.image ?? "", price: l.price };
    });
    return { id: `t${i + 1}`, name: L(...people[c.who]), city: L(...cities[homeOf[c.who]]), lines, total: roundFils(lines.reduce((n, x) => n + x.price * x.qty, 0)), at: now - c.h * HOUR, sent: c.sent, back: !!c.back };
  });

  /* ---------- the store's pages: its three policies (one written by the merchant, two following Bastah's template) and its own pages ---------- */
  const both = (en: string, a: string) => ({ en, ar: a });
  const pages = [
    {
      id: 101, type: 1, published: true, footer: true, legal: "returns", address: "returns", created: now - 740 * DAY,
      title: both("Returns and exchanges", "الاستبدال والاسترجاع"),
      content: both(
        "You can return or exchange any unopened product within 7 days of delivery.\nOpened perfumes can't be returned, unless the bottle arrived damaged.\nTo start a return, message us on WhatsApp with your order number. We refund within 3 working days.",
        "يمكنك استرجاع أو استبدال أي منتج غير مفتوح خلال 7 أيام من التوصيل.\nلا يمكن استرجاع العطور المفتوحة، إلا إذا وصلت الزجاجة تالفة.\nلبدء الاسترجاع، راسلنا على واتساب برقم طلبك. نعيد المبلغ خلال 3 أيام عمل.",
      ),
    },
    { id: 102, type: 2, published: true, footer: true, legal: "terms", auto: true, address: "terms", created: now - 740 * DAY, title: both("Terms and conditions", "الشروط والأحكام"), content: both("", "") },
    { id: 103, type: 2, published: true, footer: true, legal: "privacy", auto: true, address: "privacy", created: now - 740 * DAY, title: both("Privacy policy", "سياسة الخصوصية"), content: both("", "") },
    {
      id: 104, type: 0, published: true, footer: true, address: "about", created: now - 370 * DAY,
      title: both("About us", "من نحن"),
      content: both(
        "We are a small perfume house in Amman. We blend our oils and body mists in small batches and pack every order by hand.",
        "نحن بيت عطور صغير في عمّان. نمزج دهوننا ومعطّرات الجسم بكميات صغيرة، ونغلّف كل طلب بأيدينا.",
      ),
    },
    {
      id: 105, type: 0, published: true, footer: false, address: "delivery", created: now - 200 * DAY,
      title: both("Delivery and pickup", "التوصيل والاستلام"),
      content: both(
        "Bastah Ship delivers in 2 to 3 working days across Jordan, or the next day for 4 JOD. Orders over 25 JOD are delivered free. You can also pick your order up from our shop on University Street.",
        "يوصل شحن بسطة خلال 2 إلى 3 أيام عمل في كل الأردن، أو في اليوم التالي مقابل 4 د.أ. التوصيل مجاني للطلبات فوق 25 د.أ. ويمكنك استلام طلبك من محلنا في شارع الجامعة.",
      ),
    },
    /* written in one language only: the list shows the other language missing */
    {
      id: 106, type: 0, published: true, footer: false, address: "gift-wrapping", created: now - 30 * DAY,
      title: ar ? both("", "تغليف الهدايا") : both("Gift wrapping", ""),
      content: ar ? both("", "نغلّف أي طلب كهدية مجانًا، ونضيف بطاقة بخط اليد إن كتبت لنا رسالتك في الملاحظات.") : both("We gift-wrap any order for free, and add a handwritten card if you write your message in the notes.", ""),
    },
  ];

  /* ---------- the notifications bell: what a running store would see (no "finish your setup" welcome) ---------- */
  const note = (id: string, kind: string, params: Record<string, string>, minutesAgo: number, read = false) => ({ id, kind, params, ts: now - minutesAgo * 60_000, read });
  const newest = orderList[0];
  const nameOf = (id: number) => (products.find((x) => x.id === id) ?? products[0]).name;
  const lastDelivered = orderList.find((o) => o.status === "delivered" && o.shipBy === "dukkan");
  const notifications = [
    note("n1", "orderPlaced", { number: String(newest.id), name: newest.customer, total: keptMoney(newest.total), pay: "cash", fulfil: "delivery" }, 18),
    note("n2", "lowStock", { id: "3", name: nameOf(3), left: "3" }, 140),
    note("n3", "reminderSent", { name: people[23][ar ? 1 : 0] }, 260),
    /* a message from the store's contact form: pressing it opens the reply form (sending is off in the tour) */
    note("n9", "contactMessage", { name: people[2][ar ? 1 : 0], subject: "ra***@example.com", note: L("Hello, do you deliver to Irbid?", "مرحبًا، هل توصلون إلى إربد؟") }, 40),
    note("n4", "outOfStock", { id: "8", name: nameOf(8) }, 60 * 26, true),
    ...(lastDelivered ? [note("n5", "shipDelivered", { number: String(lastDelivered.id) }, 60 * 20, true)] : []),
    note("n6", "ticketReplied", { number: "1042", subject: L("Changing my pickup address", "تغيير عنوان الاستلام") }, 60 * 30, true),
    note("n8", "couponCreated", { code: "OILS20" }, 60 * 48, true),
  ];

  /* ---------- support tickets (kept in this tab, as the tour's Support page keeps them) ---------- */
  const tickets = [
    { id: "#1042", subject: L("Changing my pickup address", "تغيير عنوان الاستلام"), category: 0, message: L("We are moving the shop to a new street next month. How do I change the address Bastah Ship picks orders up from?", "سننقل المحل إلى شارع جديد الشهر القادم. كيف أغيّر العنوان الذي يستلم منه شحن بسطة الطلبات؟"), status: 0, created: now - 2 * DAY },
    { id: "#1031", subject: L("A size chart for the hoodie", "جدول مقاسات للهودي"), category: 4, kind: "idea", message: L("It would help to show a size chart picture beside the sizes on the product page.", "سيكون مفيدًا عرض صورة جدول المقاسات بجانب المقاسات في صفحة المنتج."), status: 1, created: now - 19 * DAY },
    { id: "#1017", subject: L("CliQ payment not showing", "دفعة كليك لا تظهر"), category: 1, message: L("A customer paid by CliQ but the order still says unpaid.", "دفع عميل عبر كليك لكن الطلب ما زال يظهر غير مدفوع."), status: 1, created: now - 46 * DAY },
  ];

  /* ---------- his own courier, should the visitor switch to it on Delivery (Bastah Ship stays the store's choice) ---------- */
  const courier: TourCourier = { kind: 0, name: L("Fast Courier", "المندوب السريع"), phone: "70 000 0099", fee: 2.5, cities: ["Amman", "Zarqa", "Salt", "Madaba"] };

  /* ---------- sign-ups: the newsletter and back-in-stock requests (numbers only, never who) ---------- */
  const signups = {
    newsletter: { total: 214, thisMonth: 23, lastWeek: 9, byLang: { ar: 168, en: 46 }, bySource: { home: 131, page: 22, product: 61 } },
    back: {
      waiting: 9, sending: 0, notified: 14, products: 2,
      groups: [
        { productId: 8, product: nameOf(8), size: "", waiting: 6, sending: 0, notified: 11, lastAt: new Date(now - 5 * HOUR).toISOString(), notifiedAt: new Date(now - 40 * DAY).toISOString(), gone: false, ready: false },
        { productId: 12, product: nameOf(12), size: "M", sizeShown: "M", colour: { ar: "خوخي", en: "Peach", hex: "#f2b8a0" }, waiting: 3, sending: 0, notified: 3, lastAt: new Date(now - 2 * DAY).toISOString(), notifiedAt: new Date(now - 12 * DAY).toISOString(), gone: false, ready: false },
      ],
    },
  };

  /* ---------- return requests: one at each step, on orders the store really delivered (the one whose money went back is an
     order that is refunded, so the reports say the same) ---------- */
  const delivered = orderList.filter((o) => o.status === "delivered" && o.channel === 1 && o.items.length > 0 && now - o.created > 2 * DAY);
  const paidBack = orderList.find((o) => o.status === "refunded" && o.items.length > 0);
  const returnPlan: { of: (typeof orderList)[number] | undefined; status: ReturnState; reason: ReturnReason; h: number; note?: string; photo?: boolean; refuse?: string }[] = [
    { of: delivered[0], status: "requested", reason: "damaged", h: 3, note: L("The bottle arrived with a crack near the cap.", "وصلت الزجاجة وفيها شق قرب الغطاء."), photo: true },
    { of: delivered[1], status: "requested", reason: "wrong", h: 9, note: L("I ordered the other scent.", "طلبت الرائحة الأخرى.") },
    { of: delivered[2], status: "accepted", reason: "different", h: 28 },
    { of: delivered[3], status: "received", reason: "changed", h: 52 },
    { of: paidBack, status: "refunded", reason: "damaged", h: 0 },
    { of: delivered[4], status: "refused", reason: "changed", h: 120, refuse: L("The perfume was opened and used.", "العطر مفتوح ومستعمل.") },
  ];
  const returns: TourReturns = {
    settings: { on: true, ask: true, days: 7, except: [], digital: false },
    list: returnPlan.flatMap((r, i): MerchantReturn[] => {
      const o = r.of;
      if (!o) return [];
      const whole = r.status === "refunded";
      const lines = whole ? o.items.map((l, k) => ({ i: k, q: l.qty })) : [{ i: 0, q: 1 }];
      const at = whole ? Math.min(now - DAY, o.created + 4 * DAY) : Math.max(("doneAt" in o && o.doneAt ? o.doneAt : o.created) + HOUR, now - r.h * HOUR);
      const offer = returnAmount(o, [], lines);
      const on = (from: ReturnState[], add: number) => from.includes(r.status) ? Math.min(now, at + add * HOUR) : undefined;
      const [answered, received, refunded] = [on(["accepted", "received", "refunded", "refused"], 2), on(["received", "refunded"], 26), on(["refunded"], 28)];
      /* the piece already back is no longer held by its order (tourReturns.ts) */
      if (received && !whole) o.items[0].took = o.items[0].qty - 1;
      return [{
        id: String(i + 1), number: o.id, source: "store", customer: o.customer, phone: o.phone, ...("city" in o && o.city ? { city: o.city } : {}), paid: o.pay, by: "customer",
        status: r.status, reason: r.reason, ...(r.note ? { note: r.note } : {}), ...(r.refuse ? { refuse: r.refuse } : {}),
        photos: r.photo && o.items[0].image ? [o.items[0].image] : [],
        lines: lines.map((l) => ({ ...l, ...(received ? { stock: r.reason !== "damaged" } : {}), name: o.items[l.i].name, qty: o.items[l.i].qty, price: o.items[l.i].price, image: o.items[l.i].image, id: o.items[l.i].id })),
        offer, most: o.total, stock: true, mail: true, created: at,
        ...(answered ? { answered } : {}), ...(received ? { received } : {}), ...(refunded ? { refunded, amount: offer, pay: "cliq" as const } : {}),
      }];
    }),
  };

  /* the newest request in the bell too */
  const asked = returns.list[0];
  if (asked) notifications.push(note("n10", "returnRequested", { number: String(asked.number) }, (now - asked.created) / 60_000));
  /* newest first: the bell shows a browser's own notices in the order they are kept */
  notifications.sort((a, b) => b.ts - a.ts);

  /* the Misk design with the tour store's pictures, in both languages (its pages then show a missing language) */
  const shown = demoConfig(perfumeStore, lang);
  const design = { ...shown, header: headerWithLanguage(shown.header, "both") };

  return {
    values: {
      "seen-setup": JSON.stringify(setup),
      "seen-products": JSON.stringify(products),
      "seen-orders": JSON.stringify(orderList),
      "seen-order-last-number": String(lastNumber),
      "seen-goal": "2500",
      "seen-coupons": JSON.stringify(coupons),
      "seen-reminders": JSON.stringify(reminders),
      "seen-repurchase": JSON.stringify(repurchase),
      "seen-storefront": JSON.stringify(design),
      "seen-pages": JSON.stringify(pages),
      [TOUR_CARTS_KEY]: JSON.stringify(carts),
      [TOUR_COURIER_KEY]: JSON.stringify(courier),
      [TOUR_SIGNUPS_KEY]: JSON.stringify(signups),
      [TOUR_RETURNS_KEY]: JSON.stringify(returns),
    },
    local: {},
    tab: {
      "seen-notifications": JSON.stringify(notifications),
      "seen-tickets": JSON.stringify(tickets),
      "seen-account-profile": JSON.stringify({ name: L("Demo owner", "صاحب المتجر"), email: "demo@example.com", phone: "70 000 0000" }),
    },
  };
}

/** The tour's return requests and settings, as kept in its storage */
export function readTourReturns(): TourReturns {
  try {
    const v = JSON.parse(hereValue(TOUR_RETURNS_KEY) ?? "null") as TourReturns | null;
    if (v && Array.isArray(v.list) && v.settings) return v;
  } catch {
    /* none kept */
  }
  return { settings: { on: true, ask: true, days: 7, except: [], digital: false }, list: [] };
}
/** (no room: it stays as it was) */
export const saveTourReturns = (v: TourReturns): void => void setHereValues({ [TOUR_RETURNS_KEY]: JSON.stringify(v) });

/** The tour's carts, as kept in its storage (empty outside the tour or when they can't be read) */
export function readTourCarts(): TourCart[] {
  try {
    const v = JSON.parse(hereValue(TOUR_CARTS_KEY) ?? "[]");
    return Array.isArray(v) ? (v as TourCart[]) : [];
  } catch {
    return [];
  }
}

/** The tour store's plan: Pro, so no screen of the tour is locked, paid for another 20 days, with what the store used of
    its limits (`products`: its own, not the deleted ones; pictures and campaign emails made up). Nothing here is saved. */
export function tourPlan(products: number, nowMs = Date.now()): MerchantPlan {
  const day = (add: number) => jordanDayKey(nowMs + add * DAY);
  return merchantPlan(PLANS_DEFAULT, { plan: "pro", since: day(-70), paidUntil: day(20) }, day(0), 0, { products, pictureBytes: 212_000_000, campaignEmails: 2_754 });
}

/** The sums of the tour's carts for a period (0: the last 7 days, 1: the last 30 days, 2: this month), as the server
    gives a real store's (components/storeCartsSummary.ts CartSums) */
export function tourCartSums(range: number, now = Date.now()) {
  const from = cartRangeStart(range, now);
  const list = readTourCarts().filter((c) => c.at >= from && c.at <= now);
  const open = list.filter((c) => !c.back);
  const recoveredCarts = list.length - open.length;
  return {
    count: list.length,
    recovered: ratePercent(recoveredCarts, list.length),
    open: open.length,
    openValue: roundFils(open.reduce((n, c) => n + c.total, 0)),
    recoveredCarts,
    remindersSent: list.reduce((n, c) => n + c.sent, 0),
  };
}

/** The tour store's visitors, made up the same way every time for a given day (the home page and Reports read them as a
    real store reads its own from the server: components/storeVisits.ts) */
export function tourVisitStats(nowMs = Date.now()): VisitStats {
  const today = new Date(`${jordanDayKey(nowMs)}T00:00:00Z`).getTime();
  /* each day's visits: about 45 a day lately, fewer a year ago, more on Thursday and Friday evenings */
  const dayVisits = (daysAgo: number) => {
    const r = series(Math.floor((today - daysAgo * DAY) / DAY))();
    const base = daysAgo <= 90 ? 40 + ((90 - daysAgo) / 90) * 14 : daysAgo <= 180 ? 24 : daysAgo <= 365 ? 13 : 10;
    const wd = new Date(today - daysAgo * DAY).getUTCDay();
    return Math.round(base * (0.75 + r * 0.5) * (wd === 4 || wd === 5 ? 1.25 : 1));
  };
  const counts = (visits: number) => ({ visitors: Math.round(visits * 0.78), visits, views: Math.round(visits * 3.1) });
  const hourShare = [1, 0.5, 0.3, 0.2, 0.2, 0.3, 0.6, 1, 1.6, 2.2, 2.8, 3, 3.2, 3.4, 3.2, 3.3, 3.6, 4.2, 5, 5.8, 6.2, 5.6, 4, 2.2];
  const shareSum = hourShare.reduce((a, b) => a + b, 0);
  const hourNow = jordanHour(nowMs);
  const todaySoFar = Math.round(dayVisits(0) * (hourShare.slice(0, hourNow + 1).reduce((a, b) => a + b, 0) / shareSum));
  const sumDays = (from: number, to: number) => {
    let n = 0;
    for (let i = from; i <= to; i++) n += i === 0 ? todaySoFar : dayVisits(i);
    return n;
  };
  const dateOf = (daysAgo: number) => new Date(today - daysAgo * DAY).toISOString().slice(0, 10);
  const monthDays = new Date(today).getUTCDate() - 1;
  const lastHour = Math.max(4, Math.round((dayVisits(0) * hourShare[hourNow]) / shareSum));
  const rm = series(Math.floor(nowMs / (5 * 60_000)));
  /* the hour's visitors shared out over its twelve bars, so the bars add up to the number over them */
  const shares = Array.from({ length: 12 }, () => 0.4 + rm() * 1.2);
  const upTo = (i: number) => Math.round((counts(lastHour).visitors * shares.slice(0, i).reduce((a, b) => a + b, 0)) / shares.reduce((a, b) => a + b, 0));
  const minutes = shares.map((_, i) => upTo(i + 1) - upTo(i));
  const hours = Array.from({ length: 24 }, (_, i) => {
    const at = Math.floor(nowMs / HOUR) * HOUR - (23 - i) * HOUR;
    const h = jordanHour(at);
    const v = Math.round((dayVisits(at < today ? 1 : 0) * hourShare[h]) / shareSum);
    return { at, visitors: Math.round(v * 0.8), views: Math.round(v * 3.1) };
  });
  const sourceShare: [VisitSource, number][] = [["instagram", 0.38], ["whatsapp", 0.24], ["direct", 0.16], ["google", 0.1], ["tiktok", 0.07], ["facebook", 0.04], ["other", 0.01]];
  const month30 = sumDays(0, 29);
  const weekHours = Array.from({ length: 7 }, (_, wd) => hourShare.map((s) => Math.round(((month30 / 7) * s * (wd === 4 || wd === 5 ? 1.25 : 0.95)) / shareSum)));
  return {
    lastHour: counts(lastHour),
    today: counts(todaySoFar),
    yesterday: counts(dayVisits(1)),
    week: counts(sumDays(0, 6)),
    days30: counts(month30),
    month: counts(sumDays(0, monthDays)),
    minutes,
    hours,
    days: Array.from({ length: 30 }, (_, i) => ({ day: dateOf(29 - i), ...counts(29 - i === 0 ? todaySoFar : dayVisits(29 - i)) })),
    sources: sourceShare.map(([source, s]) => ({ source, visits: Math.round(month30 * s) })),
    products: [[1, 0.22], [10, 0.18], [2, 0.15], [12, 0.12], [6, 0.1], [3, 0.09], [7, 0.07], [4, 0.04], [11, 0.03]].map(([id, s]) => ({ id, views: Math.round(month30 * 1.4 * s) })),
    history: Array.from({ length: 730 }, (_, i) => ({ day: dateOf(729 - i), visits: 729 - i === 0 ? todaySoFar : dayVisits(729 - i) })),
    weekHours,
  };
}
