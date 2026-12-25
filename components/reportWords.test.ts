/* A report file shows a city and its commas in the file's language, also in a month closed before (its saved cells stay as
   they are), and the busiest hours say the right part of the day at both ends (23 Dec 2026) */
import { describe, expect, it } from "vitest";
import { hourWords } from "./jordanTime";
import { buildRaw, formatFile, type FileInput, type Lang, type ReportOrder } from "./reportColumns";
import { reportsCopy } from "./reportsContent";

const at = Date.UTC(2026, 9, 5, 9);
const order = (id: number, city: string, phone: string) =>
  ({ id, customer: `c${id}`, phone, total: 5, delivery: 0, items: [{ id: 1, name: "قميص، قطن", qty: 1, price: 5, size: "M", colour: { ar: "أحمر", en: "Red" } }], status: "delivered", channel: 1, pay: "cash", payment: "paid", created: at, city, facts: { soldAt: at } }) as unknown as ReportOrder;
const input = (lang: Lang) => ({ lang, orders: [order(1, "Amman", "0791111111"), order(2, "عمّان", "0792222222"), order(3, "قرية", "0793333333")], products: [{ id: 1, name: "p", categories: ["A", "B"], quantity: 1, lowAt: 0 }], visits: null, carts: null, now: new Date(Date.UTC(2026, 11, 1)) }) as unknown as FileInput;
const P = { kind: "month", year: 2026, month: 10 } as const;
const col = (section: number, lang: Lang, id: string) => formatFile(buildRaw(section, P, input(lang)), [id]).rows.slice(1).map((r) => r[r.length - 1]).filter((v) => v !== "المجموع" && v !== "Total" && v !== "");

describe("words in a file's language", () => {
  it("one city has one name, whichever language it was chosen in", () => {
    for (const section of [2, 7]) {
      expect(col(section, "ar", "city").sort()).toEqual(["عمّان", "عمّان", "قرية"].sort());
      expect(col(section, "en", "city").sort()).toEqual(["Amman", "Amman", "قرية"].sort());
    }
  });
  it("what is kept stays as saved", () => {
    const f = buildRaw(2, P, input("ar"));
    const before = JSON.stringify(f);
    formatFile(f, ["city"]);
    expect(JSON.stringify(f)).toBe(before);
    expect(f.cells.map((r) => r[f.ids.indexOf("city")])).toContain("Amman");
  });
  it("commas, also in a month saved with the Arabic one; a product's own name is not touched", () => {
    expect(col(7, "en", "products")[0]).toBe("قميص، قطن (M, Red) × 1");
    expect(col(7, "ar", "products")[0]).toBe("قميص، قطن (M، أحمر) × 1");
    expect(col(6, "en", "category")).toContain("A, B");
    expect(col(6, "ar", "category")).toContain("A، B");
    const old = buildRaw(7, P, input("en"));
    const i = old.ids.indexOf("products");
    old.cells = old.cells.map((r) => r.map((v, j) => (j === i ? "قميص، قطن (M، Red) × 1" : v)));
    expect(formatFile(old, ["products"]).rows[1][0]).toBe("قميص، قطن (M, Red) × 1");
  });
});

describe("the busiest hours", () => {
  const en = reportsCopy.en.heat.hourRange;
  const ar = reportsCopy.ar.heat.hourRange;
  it("each end's own part of the day", () => {
    expect([en(22, 24), en(10, 12), en(8, 10), en(20, 22), en(11, 13), en(0, 2)]).toEqual(["10 pm to 12 am", "10 am to 12 pm", "8 to 10 am", "8 to 10 pm", "11 am to 1 pm", "12 to 2 am"]);
    expect([ar(22, 24), ar(10, 12), ar(8, 10), ar(12, 14), ar(14, 16), ar(20, 22)]).toEqual(["10 مساءً إلى 12 صباحًا", "10 صباحًا إلى 12 ظهرًا", "8 إلى 10 صباحًا", "12 إلى 2 ظهرًا", "2 ظهرًا إلى 4 عصرًا", "8 إلى 10 مساءً"]);
  });
  it("no two windows read the same, and each end is the hour's own words", () => {
    for (const [f, lang] of [[en, "en"], [ar, "ar"]] as const) {
      const all = Array.from({ length: 23 }, (_, c) => f(c, c + 2));
      expect(new Set(all).size).toBe(23);
      all.forEach((s, c) => expect(s.endsWith(hourWords((c + 2) % 24, lang))).toBe(true));
    }
  });
});
