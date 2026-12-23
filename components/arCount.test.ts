/* Arabic counts in their counted form: 1, 2, 3 to 10, 11 to 99, then 100, 103, 111 */
import { describe, expect, it } from "vitest";
import { arCount, arFew } from "./arCount";
import { boardCopy, piecesText } from "./ordersContent";
import { productsCopy } from "./productsContent";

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
});
