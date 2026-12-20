/* Gross sales «?» help (Reports Summary, reportsContent.ts sec.gross, and the Reports overview, content.ts reports.help
   totalSales), Arabic and English in step: a sale stays a sale on its sale day (R1), so a refunded order IS in the gross
   of its sale period and its refund shows under Refunds on the refund day. Only orders cancelled before they became a
   sale, and test orders, are left out. */
import { describe, expect, it } from "vitest";
import { reportsCopy } from "./reportsContent";
import { content } from "./content";

const texts = {
  en: [reportsCopy.en.sec.gross.desc, content.en.reports.help.totalSales.desc],
  ar: [reportsCopy.ar.sec.gross.desc, content.ar.reports.help.totalSales.desc],
};

describe("Gross sales help: refunded sales stay on their sale day", () => {
  it("English: never says refunded orders aren't in it; says where the refund shows", () => {
    for (const s of texts.en) {
      expect(s).not.toMatch(/refunded (and test )?orders aren't in it/i);
      expect(s).toContain("Orders cancelled before they became a sale, and test orders, aren't in it.");
      expect(s).toContain("An order refunded or cancelled after it was sold stays on its sale day, and its refund shows under Refunds on the refund day.");
    }
  });

  it("Arabic: the same, in step", () => {
    for (const s of texts.ar) {
      expect(s).not.toContain("الملغاة والمستردة");
      expect(s).toContain("الطلبات التي أُلغيت قبل أن تصير مبيعة، والطلبات التجريبية، لا تدخل فيه.");
      expect(s).toContain("والطلب الذي استرجعته أو ألغيته بعد بيعه يبقى في يوم بيعه، ويظهر استرجاعه في المرتجعات يوم الاسترجاع.");
    }
  });
});
