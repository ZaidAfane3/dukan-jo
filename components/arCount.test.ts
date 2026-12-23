/* Arabic counts in their counted form: 1, 2, 3 to 10, 11 to 99, then 100, 103, 111 */
import { describe, expect, it } from "vitest";
import { arCount, arFew, arNoun, secondsText, viewsText, visitsText } from "./arCount";
import { content } from "./content";
import { boardCopy, piecesText } from "./ordersContent";
import { productsCopy } from "./productsContent";
import { waitText } from "./Reminders";
import { reportsCopy } from "./reportsContent";

const b = boardCopy.ar;

describe("Arabic counts", () => {
  it("arCount and its verb", () => {
    const w = { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" };
    expect([1, 2, 3, 10, 11, 99, 100, 101, 102, 103, 111, 200].map((n) => arCount(n, w))).toEqual([
      "منتج واحد", "منتجان", "3 منتجات", "10 منتجات", "11 منتجًا", "99 منتجًا", "100 منتج", "101 منتج", "102 منتج", "103 منتجات", "111 منتجًا", "200 منتج",
    ]);
    expect([2, 3, 10, 11, 103].map(arFew)).toEqual([false, true, true, false, true]);
  });
  it("the orders board and the archive", () => {
    expect([2, 3, 11, 100].map(b.selectedMany)).toEqual(["طلبان محددان", "3 طلبات محددة", "11 طلبًا محددًا", "100 طلب محدد"]);
    expect([2, 3, 11].map(b.archivedMany)).toEqual(["نُقل طلبان إلى الأرشيف", "نُقلت 3 طلبات إلى الأرشيف", "نُقل 11 طلبًا إلى الأرشيف"]);
    expect([0, 1, 2, 3, 11, 100].map(b.deliveredAgo)).toEqual(["سُلِّم قبل قليل", "سُلِّم قبل قليل", "سُلِّم قبل يومين", "سُلِّم قبل 3 أيام", "سُلِّم قبل 11 يومًا", "سُلِّم قبل 100 يوم"]);
    expect([1, 2, 5, 12, 103].map((n) => piecesText(n, "ar"))).toEqual(["قطعة واحدة", "قطعتان", "5 قطع", "12 قطعة", "103 قطع"]);
    expect(boardCopy.en.selectedMany(3)).toBe("3 orders selected");
  });
  it("products", () => {
    expect([1, 2, 3, 11, 103].map(productsCopy.ar.undoHidden)).toEqual(["أُخفي المنتج من متجرك", "أُخفي منتجان من متجرك", "أُخفيت 3 منتجات من متجرك", "أُخفي 11 منتجًا من متجرك", "أُخفيت 103 منتجات من متجرك"]);
  });
  it("the stock in the products list and its totals", () => {
    expect([0, 1, 2, 4, 11, 100, 1250].map(productsCopy.ar.pcs)).toEqual(["0 قطعة", "قطعة واحدة", "قطعتان", "4 قطع", "11 قطعة", "100 قطعة", "1,250 قطعة"]);
    expect([1, 4].map(productsCopy.en.pcs)).toEqual(["1 piece", "4 pcs"]);
    expect([1, 4].map(productsCopy.en.pieces)).toEqual(["1 piece", "4 pieces"]);
  });
  it("the noun under a big figure, an average too", () => {
    for (const unit of [reportsCopy.ar.ordersUnit, reportsCopy.ar.sec.orderUnit])
      expect([0, 1, 2, 2.5, 3, 33, 100, 103].map(unit)).toEqual(["طلب", "طلب", "طلب", "طلب", "طلبات", "طلبًا", "طلب", "طلبات"]);
    expect([1, 2.5, 3].map(reportsCopy.en.ordersUnit)).toEqual(["order", "orders", "orders"]);
    expect([1, 7, 11].map((n) => arNoun(n, content.ar.home.cartsToday).split(" ")[0])).toEqual(["سلة", "سلات", "سلة"]);
  });
  it("visits, page views, seconds and a reminder's wait", () => {
    expect([1, 2, 4, 1103].map((n) => visitsText(n, true))).toEqual(["زيارة واحدة", "زيارتان", "4 زيارات", "1,103 زيارات"]);
    expect([1, 2, 5, 20].map((n) => viewsText(n, true))).toEqual(["مشاهدة صفحة واحدة", "مشاهدتا صفحة", "5 مشاهدات صفحة", "20 مشاهدة صفحة"]);
    expect([visitsText(1, false), viewsText(1, false), viewsText(2, false)]).toEqual(["1 visit", "1 page view", "2 page views"]);
    expect([1, 2, 5, 60].map((n) => secondsText(n, "ar"))).toEqual(["ثانية واحدة", "ثانيتين", "5 ثوانٍ", "60 ثانية"]);
    expect(secondsText(1, "en")).toBe("1 second");
    expect([1, 2, 3, 30, 100].map((n) => waitText(n, 1, true))).toEqual(["يوم واحد", "يومان", "3 أيام", "30 يومًا", "100 يوم"]);
    expect([waitText(1, 0, false), waitText(24, 0, false), waitText(24, 0, true)]).toEqual(["1 hour", "24 hours", "24 ساعة"]);
  });
});
