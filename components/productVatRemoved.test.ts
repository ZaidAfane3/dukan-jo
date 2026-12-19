/* A product saved with a VAT rate Bastah has since taken off Diwan's list: the product form opens on the standard rate
   (the one its new orders save, components/reportFacts.ts productVat) and says so, in Arabic and English, so the form
   never shows a rate orders will not use. */
import { describe, expect, it } from "vitest";
import { productVat } from "./reportFacts";
import { productsCopy } from "./productsContent";
import { vatOnOpen } from "./Products";

const tax = { rates: [1600, 1000, 0], standard: 1600 };

describe("product form: a VAT rate Bastah removed", () => {
  it("moves the draft to the standard rate and remembers the removed one", () => {
    const got = vatOnOpen("700", tax);
    expect(got).toEqual({ vat: "", removed: 700 });
    /* what the form shows is what new orders save */
    expect(productVat({ vatBp: got.vat === "" ? undefined : Number(got.vat) }, tax)).toBe(productVat({ vatBp: 700 }, tax));
  });

  it("keeps a rate still offered, the standard one and none", () => {
    expect(vatOnOpen("1000", tax)).toEqual({ vat: "1000", removed: null });
    expect(vatOnOpen("0", tax)).toEqual({ vat: "0", removed: null });
    expect(vatOnOpen("1600", tax)).toEqual({ vat: "1600", removed: null });
    expect(vatOnOpen("", tax)).toEqual({ vat: "", removed: null });
  });

  it("says so in Arabic and English", () => {
    expect(productsCopy.en.vatGone("7", "16")).toBe("7% is no longer offered: the standard 16% is used");
    expect(productsCopy.ar.vatGone("7", "16")).toBe("نسبة 7% لم تعد متاحة، تُستخدم النسبة الأساسية 16%");
  });
});
