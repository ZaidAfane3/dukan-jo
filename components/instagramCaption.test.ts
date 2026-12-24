/* The price read from an Instagram caption: taken only when nothing else could be meant, else none, with "check the
   price" on the review card (doubtfulPrice). */
import { describe, expect, it } from "vitest";
import { captionPrice, doubtfulPrice, productFromCaption, unsurePrice } from "./instagramCaption";

const CLEAR: [string, number][] = [
  ["Dress 15 JD", 15],
  ["Dress 15JD", 15],
  ["JD15", 15],
  ["JOD 15", 15],
  ["Dress 15.5 JOD", 15.5],
  ["Dress 0,500 JD", 0.5],
  ["Dress J.D 12", 12],
  ["Price: 15", 15],
  ["Price 15 JD", 15],
  ["Price: 25 JDs", 25],
  ["price 15 for the set", 15],
  ["Price 15 for 2 pieces", 15],
  ["Now 20JD instead of 30", 20],
  ["Only 20 JD!", 20],
  ["iPhone 15: JD 500", 500],
  ["iPhone 15 - JOD 500", 500],
  ["iPhone 15 - 500 JD", 500],
  ["iPhone 15\nJOD 500", 500],
  ["35 JD 50ml", 35],
  ["35 JD 50 ml", 35],
  ["20 JD 3 colors", 20],
  ["Size 38 - 25 JD", 25],
  ["Set of 3 pieces 20 JD", 20],
  ["20 JD 2024 collection", 20],
  ["20 JD\n0791234567", 20],
  ["20 JD 0791234567", 20],
  ["20 JD 079 123 4567", 20],
  ["Price 20 / pair", 20],
  ["Price 15 in all sizes", 15],
  ["Price 15 M, L, XL", 15],
  ["Price 15 - 2 sizes", 15],
  ["45 JD 38-44", 45],
  ["15 JD, delivery in 2-3 days", 15],
  ["15 JD 2-3 days delivery", 15],
  ["20 JD free delivery", 20],
  ["20 JD delivery included", 20],
  ["Free delivery 20 JD", 20],
  ["20 JD with delivery", 20],
  ["20 JD, open 24/7", 20],
  ["After discount 20 JD", 20],
  ["15 JD (21$)", 15],
  ["فستان ١٥ دينار", 15],
  ["فستان 15 دينار أردني", 15],
  ["15دينار فقط", 15],
  ["بـ 15 دينار", 15],
  ["ب15 دينار", 15],
  ["السعر 15 د.أ", 15],
  ["15 د.أ.", 15],
  ["فستان السعر 12.500", 12.5],
  ["السعر: ١٥", 15],
  ["السعر 15 للقطعة", 15],
  ["سعر الحبة 5 دنانير", 5],
  ["عطر 100 مل JD 20", 20],
  ["عطر 100 مل 20 دينار", 20],
  ["فستان 25 دينار 3 ألوان", 25],
  ["فستان 25 دينار - 38 40 42", 25],
  ["فستان 25 دينار مقاسات 38 40", 25],
  ["السعر شامل التوصيل 20 دينار", 20],
  ["20 دينار شامل التوصيل", 20],
  ["20 دينار والتوصيل مجاني", 20],
  ["توصيل مجاني، السعر 20 دينار", 20],
  ["السعر 15 مقاسات 38 40", 15],
  ["السعر 15 يوم الجمعة فقط", 15],
  ["مفرش 25 دينار 60×90 سم", 25],
  ["بعد الخصم 20 دينار", 20],
  ["خصم 20% السعر 25 دينار", 25],
  ["٢٠ دينار والتوصيل خلال ٣ أيام", 20],
];

const DOUBTED = [
  "iPhone 15 JOD 500",
  "Samsung S24 JD 650",
  "ساعة موديل 2024 JD 45",
  "Dress size 38 JD 25",
  "PS5 JOD 400",
  "iPhone 15 JD 500 / piece",
  "iPhone 15 JD 500 in stock",
  "iPhone 15 JD 500 - 2 years warranty",
  "iPhone 15 JD 500 1 year warranty",
  "Price 25$",
  "Price 25 USD",
  "Price 25 €",
  "السعر 25 دولار",
  "السعر ٢٥ ريال",
  "السعر 100 درهم",
  "عطر 20 دينار كويتي",
  "price 2 pieces 15",
  "price 2 for 15",
  "2 for 15 JD",
  "حبتين بـ 15 دينار",
  "التوصيل 2 دينار",
  "رسوم التوصيل داخل عمان: 3 دنانير",
  "Delivery 3 JD",
  "+ 3 JD delivery",
  "توصيل مجاني للطلبات فوق 30 دينار",
  "Free delivery over 30 JD",
  "10 - 15 JD",
  "10-15 JD",
  "10 to 15 JD",
  "من 10 إلى 15 دينار",
  "السعر: 10-15 دينار",
  "السعر 10-15",
  "15 JD - 20",
  "خصم 5 دنانير",
  "Save 5 JD",
  "5 JD off",
  "كان 30 دينار",
  "عربون 10 دنانير",
  "was 20 JD now 15 JD",
  "بدل 30 دينار بسعر 20",
  "السعر 500 فلس",
  "15 دينار و500 فلس",
  "15 دينار ونصف",
  "السعر 15 ألف",
  "Villa JD 15k",
  "1 500 JD",
  "2,500 JD",
  "٢،٥٠٠ دينار",
  "JOD 1,250",
];

const NONE = ["", "New collection", "Call 0791234567", "15,20,25 JD", "١٥،٢٠،٢٥ دينار", "سعر القطعة 15", "iPhone 15", "$25"];

describe("the price in a caption", () => {
  it.each(CLEAR)("%s", (caption, price) => {
    expect(captionPrice(caption)).toBe(price);
    expect(doubtfulPrice(caption)).toBe(false);
  });
  it.each(DOUBTED)("not certain: %s", (caption) => {
    expect(captionPrice(caption)).toBeNull();
    expect(doubtfulPrice(caption)).toBe(true);
  });
  it.each(NONE)("none written: %s", (caption) => {
    expect(captionPrice(caption)).toBeNull();
    expect(doubtfulPrice(caption)).toBe(false);
  });
  it("dinars or fils still has its own hint", () => {
    expect(unsurePrice("2,500 JD")).toBe("2,500");
    expect(unsurePrice("iPhone 15 JOD 500")).toBeNull();
  });
  it("long runs of spaces, emoji or dashes are read at once, with the same name and price", () => {
    const many = 40_000;
    const from = performance.now();
    expect(productFromCaption(`Dress${" ".repeat(many)}25${" ".repeat(many)}JD${" ".repeat(many)}`)).toMatchObject({ name: "Dress", price: 25 });
    expect(productFromCaption(`Dress 25 JD price${"\u{1F600}".repeat(many)}`)).toMatchObject({ price: 25 });
    expect(productFromCaption(`Dress${"-".repeat(many)}Red`)).toMatchObject({ price: null });
    expect(performance.now() - from).toBeLessThan(1500);
  });
  it("a caption full of amounts takes time by its length, not by its square", () => {
    /* the quickest of a few readings, so a busy computer does not count */
    const quickest = (caption: string, price: number) => {
      let best = Infinity;
      for (let i = 0; i < 6; i++) {
        const from = performance.now();
        expect(productFromCaption(caption).price).toBe(price);
        best = Math.min(best, performance.now() - from);
      }
      return best;
    };
    /* 2,200 letters is Instagram's longest caption; four times as long takes about 4 times as long, not 16 */
    for (const piece of ["2JDس", "2دينارس", "2 دينار س"]) {
      const caption = piece.repeat(Math.floor(2_200 / piece.length));
      const one = quickest(caption, 2);
      expect(quickest(caption.repeat(4), 2) / one, piece).toBeLessThan(9);
    }
  }, 60_000);
  it("what is said far from the amount does not change its price", () => {
    expect(captionPrice(`${"قماش ناعم ".repeat(200)}فستان 25 دينار ${"قماش ناعم ".repeat(200)}`)).toBe(25);
    expect(captionPrice(`${"soft ".repeat(200)}Delivery 3 JD ${"soft ".repeat(200)}`)).toBeNull();
  });
  it("a doubted amount stays in the name, a clear one leaves it", () => {
    expect(productFromCaption("iPhone 15 JOD 500")).toMatchObject({ name: "iPhone 15 JOD 500", price: null });
    expect(productFromCaption("Dress 25 JDs")).toMatchObject({ name: "Dress", price: 25 });
    expect(productFromCaption("عطر بسعر 20 دينار فقط")).toMatchObject({ name: "عطر", price: 20 });
  });
});
