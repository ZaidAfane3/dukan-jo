/* Report files build fast (audit round 2, finding 41, R20): a year of 10,000 orders makes the Order lines file (every
   column) and the Customers file well under a second each in Node. The files are made on the merchant's own page, so a
   slow one freezes it. Date cells reuse one formatter per language and kind, and money cells are written from whole
   fils, with exactly the text they had before. */
import { describe, expect, it } from "vitest";
import { buildFile, columnsOf, dayText, money, monthText, type FileInput, type ReportOrder } from "./reportColumns";
import { merchantMoney } from "./moneyText";
import type { Period } from "./storeNumbers";

const J = (iso: string) => new Date(`${iso}+03:00`).getTime();
const NOW = new Date("2026-12-19T12:00:00+03:00");
const YEAR: Period = { kind: "year", year: 2026 };

/* 10,000 orders over 2026 (a seeded random store: 60% store orders, 3,000 customers, 1-3 pieces each) */
function yearOfOrders(): ReportOrder[] {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const from = J("2026-01-01T00:00:00");
  const to = J("2026-12-19T00:00:00");
  const out: ReportOrder[] = [];
  for (let i = 0; i < 10_000; i++) {
    const t = Math.floor(from + rnd() * (to - from));
    const store = rnd() < 0.6;
    const q = 1 + Math.floor(rnd() * 3);
    out.push({
      id: 1000 + i,
      customer: `C${i % 3000}`,
      phone: `079${String(i % 3000).padStart(7, "0")}`,
      total: q * 12.5 + 3,
      delivery: 3,
      status: "delivered",
      channel: store ? 1 : 0,
      ...(store ? { store: true } : {}),
      commissionBp: 250,
      pay: "cash",
      items: [{ id: 1, name: "X", qty: q, price: 12.5, cost: 5 }],
      created: t,
      doneAt: t + 86_400_000,
      facts: { soldAt: t + 86_400_000, moves: [], ...(store ? { owes: [{ at: t + 86_400_000, on: true }] } : {}) },
    } as unknown as ReportOrder);
  }
  return out;
}

const ORDERS = yearOfOrders();
const input = (lang: "ar" | "en"): FileInput => ({ lang, orders: ORDERS, products: [], visits: null, carts: null, statement: null, rateBp: 250, now: NOW });
/* the quickest of three builds (the first one also warms the code up) */
function ms(section: number, lang: "ar" | "en"): { ms: number; rows: number } {
  let best = Infinity;
  let rows = 0;
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    rows = buildFile(section, columnsOf(section).map((c) => c.id), YEAR, input(lang)).rows.length;
    best = Math.min(best, performance.now() - t0);
  }
  return { ms: best, rows };
}

describe("report files: a year of 10,000 orders builds well under a second (finding 41)", () => {
  it("Order lines, every column, Arabic and English", () => {
    for (const lang of ["en", "ar"] as const) {
      const r = ms(7, lang);
      expect(r.rows).toBe(10_001);
      expect(r.ms).toBeLessThan(700);
    }
  }, 60_000);

  it("Sales (every column: the Summary's figures on each of its 353 day rows) and Orders", () => {
    for (const section of [0, 1]) {
      const r = ms(section, "en");
      expect(r.rows).toBe(355);
      /* R12 "well under a second" (round 3, finding 36): the Sales file no longer works out the Wallet's commission it
         never shows: about 0.35 s alone. The bar is R12's one second, because the full suite runs files side by side and
         the same build then takes up to about 0.75 s (a 0.5 s bar failed there with nothing slower) */
      expect(r.ms).toBeLessThan(1000);
    }
  }, 60_000);

  it("Customers, every column", () => {
    const r = ms(2, "en");
    expect(r.rows).toBe(3_001);
    expect(r.ms).toBeLessThan(700);
  }, 60_000);
});

describe("cells keep their text", () => {
  it("money from whole fils: the same text as the merchant's pages, without the thousands comma", () => {
    const cases = [0, 1, 22, 18.5, 14.475, 0.005, 0.1665, 0.5025, 1250.5, 1234567.891, -5, -0.5, -14.475, -0.0004, 0.0004, 99.999, 99.9995, 1e9 + 0.25];
    for (const n of cases) expect(money(n)).toBe(merchantMoney(n).replace(/,/g, ""));
    let seed = 3;
    for (let i = 0; i < 5000; i++) {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      const n = Math.round(((seed / 2 ** 31) - 0.3) * 2e8) / 1e3 + (i % 7) * 1e-4;
      expect(money(n)).toBe(merchantMoney(n).replace(/,/g, ""));
    }
    expect(money(NaN)).toBe("0.00");
  });

  it("days and months as before, in both languages", () => {
    expect(dayText("2026-12-19", "en")).toBe("19 December 2026");
    expect(monthText("2026-12", "en")).toBe("December 2026");
    expect(dayText("2026-12-19", "ar")).toBe("19 ديسمبر 2026");
    expect(monthText("2026-12", "ar")).toBe("ديسمبر 2026");
  });

  it("Order lines date cells in Jordan time (a fresh formatter each cell gave the same text)", () => {
    const o = { ...ORDERS[0], id: 1, created: J("2026-12-19T23:30:00"), status: "delivered", doneAt: J("2026-12-20T01:15:00"), commissionAt: undefined } as ReportOrder;
    for (const lang of ["en", "ar"] as const) {
      /* the period runs to the 20th, the day it was delivered (R21: a closed period shows the order as it stood at its end) */
      const b = buildFile(7, ["number", "placedAt", "deliveredAt"], { kind: "custom", from: "2026-12-19", to: "2026-12-20" }, { ...input(lang), orders: [o], now: new Date("2026-12-21T12:00:00+03:00") });
      const fresh = (t: number, time: boolean) =>
        new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-ca-gregory-nu-latn" : "en-GB-u-ca-gregory", { timeZone: "Asia/Amman", day: "numeric", month: "short", year: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}) }).format(new Date(t));
      expect(b.rows[1]).toEqual(["#1", fresh(o.created, true), fresh(J("2026-12-20T01:15:00"), false)]);
    }
    expect(buildFile(7, ["placedAt"], { kind: "custom", from: "2026-12-19", to: "2026-12-19" }, { ...input("en"), orders: [o] }).rows[1]).toEqual(["19 Dec 2026, 23:30"]);
  });
});

describe("report files: a big product list is read once per file, not once per day row (R37, finding 19 of 20 Dec 2026)", () => {
  /* 10,000 products: the Sales and Orders files ask for the products on each of their 353 day rows. Read once per file,
     they cost next to nothing; read on every row, the file took 3-4 times as long (2.3 s against 0.2 s for Sales). Timed
     against the same file with no products, in the same run, so a busy machine slows both alike. */
  const PRODUCTS = Array.from({ length: 10_000 }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, price: 10, sale: null, cost: 4, quantity: 5, lowAt: 2, unlimited: false, hidden: false, category: "c" })) as unknown as FileInput["products"];
  const best = (section: number, products: FileInput["products"]) => {
    let b = Infinity;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      buildFile(section, columnsOf(section).map((c) => c.id), YEAR, { ...input("en"), products });
      b = Math.min(b, performance.now() - t0);
    }
    return b;
  };
  it("Sales and Orders, every column, with 10,000 products: about as fast as with none", () => {
    for (const section of [0, 1]) {
      const none = best(section, []);
      const many = best(section, PRODUCTS);
      expect(many).toBeLessThan(none * 1.5 + 50);
    }
  }, 60_000);
});
