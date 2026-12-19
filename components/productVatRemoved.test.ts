/* A product saved with a VAT rate Bastah has since taken off Diwan's list: the product form opens on the standard rate
   (the one its new orders save, components/reportFacts.ts productVat) and says so, in Arabic and English, so the form
   never shows a rate orders will not use. */
import { describe, expect, it } from "vitest";
import { productVat } from "./reportFacts";
import { productsCopy } from "./productsContent";
import { vatOnOpen, vatToSave } from "./Products";
import { SALES_TAX_DEFAULTS } from "./diwan/platformSettings";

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

/* audit round 3, finding 24: the form decided "removed" once, from the settings known when it opened (the defaults or an
   old cached copy until the server answers), and the next save kept that: a valid 12% moved to the standard 16% */

describe("product form: VAT worked out from stale settings never sticks", () => {
  const diwan = { rates: [1600, 1200, 0], standard: 1600 };

  it("opened on the defaults, 12% looks removed; Diwan's real list keeps it (the form works it out again)", () => {
    expect(SALES_TAX_DEFAULTS.rates.includes(1200)).toBe(false);
    expect(vatOnOpen("1200", SALES_TAX_DEFAULTS)).toEqual({ vat: "", removed: 1200 });
    expect(vatOnOpen("1200", diwan)).toEqual({ vat: "1200", removed: null });
  });

  it("a save before the server answered, VAT untouched: the product keeps its own 12%, not the standard", () => {
    const draft = vatOnOpen("1200", SALES_TAX_DEFAULTS).vat;
    const saved = vatToSave(draft, { touched: false, heard: false, stored: 1200 });
    expect(saved).toBe(1200);
    expect(productVat({ vatBp: saved }, diwan)).toBe(1200);
  });

  it("once the server answered, the draft (worked out again on Diwan's list) is saved", () => {
    expect(vatToSave(vatOnOpen("1200", diwan).vat, { touched: false, heard: true, stored: 1200 })).toBe(1200);
    /* a rate Diwan really removed moves to the standard */
    expect(vatToSave(vatOnOpen("700", diwan).vat, { touched: false, heard: true, stored: 700 })).toBeUndefined();
  });

  it("the merchant's own pick is always saved", () => {
    expect(vatToSave("", { touched: true, heard: false, stored: 1200 })).toBeUndefined();
    expect(vatToSave("0", { touched: true, heard: false, stored: 1200 })).toBe(0);
    expect(vatToSave("", { touched: false, heard: false, stored: undefined })).toBeUndefined();
  });
});
