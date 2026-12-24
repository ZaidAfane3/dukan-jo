import { describe, expect, it } from "vitest";
import { sanitizeDesign } from "./safeDesign";
import { designLanguage, draftLanguage, formLangs, storeDesignLanguage, headerWithLanguage, storeArabicOnly, storeLanguage, storeOnlyLang } from "./storeEnglish";

describe("store language (owner, 18 Dec 2026)", () => {
  it("reads a design from before the choice as it meant: the language button on is both, off or no design is Arabic", () => {
    expect(designLanguage(null)).toBe("ar");
    expect(designLanguage({})).toBe("ar");
    expect(designLanguage({ header: { showLanguage: false } })).toBe("ar");
    expect(designLanguage({ header: { showLanguage: true } })).toBe("both");
  });

  it("the chosen language wins over the old switch, and a wrong value is ignored", () => {
    expect(designLanguage({ header: { storeLanguage: "en", showLanguage: true } })).toBe("en");
    expect(designLanguage({ header: { storeLanguage: "both", showLanguage: false } })).toBe("both");
    expect(designLanguage({ header: { storeLanguage: "fr", showLanguage: true } })).toBe("both");
  });

  it("with Diwan's switch off every store is in both languages", () => {
    const en = { header: { storeLanguage: "en" } };
    expect(storeLanguage(en, false)).toBe("both");
    expect(storeOnlyLang(en, false)).toBeNull();
    expect(storeOnlyLang(en, true)).toBe("en");
    expect(storeArabicOnly(en, true)).toBe(false);
    expect(storeArabicOnly(null, true)).toBe(true);
  });

  it("setting it keeps the language button in step", () => {
    expect(headerWithLanguage({ showLanguage: false }, "both")).toEqual({ showLanguage: true, storeLanguage: "both" });
    expect(headerWithLanguage({ showLanguage: true }, "en")).toEqual({ showLanguage: false, storeLanguage: "en" });
  });

  it("forms ask the store's languages only, the dashboard's first", () => {
    expect(formLangs("ar", "en")).toEqual(["ar"]);
    expect(formLangs("en", "ar")).toEqual(["en"]);
    expect(formLangs("both", "en")).toEqual(["en", "ar"]);
    expect(formLangs("both", "ar")).toEqual(["ar", "en"]);
  });

  it("is kept when a design is cleaned, and a wrong value is dropped", () => {
    const kept = sanitizeDesign({ header: { storeLanguage: "en", showLanguage: false } }) as { header?: { storeLanguage?: unknown } };
    expect(kept.header?.storeLanguage).toBe("en");
    const dropped = sanitizeDesign({ header: { storeLanguage: "xx", showLanguage: true } }) as { header?: { storeLanguage?: unknown } };
    expect(dropped.header?.storeLanguage).toBeUndefined();
  });
});

describe("a theme put on keeps the store's language", () => {
  it("withThemeLook leaves header.storeLanguage and showLanguage as they were", async () => {
    const { defaultConfig, withThemeLook } = await import("./storefront/config");
    const cur = { ...defaultConfig, header: headerWithLanguage(defaultConfig.header, "en") };
    const look = { ...defaultConfig, header: { ...defaultConfig.header, showLanguage: true, storeLanguage: "both" as const } };
    const out = withThemeLook(cur, look, { navLinks: [], footer: cur.footer });
    expect(designLanguage(out)).toBe("en");
    expect(out.header.showLanguage).toBe(false);
  });
});

/* review round 2 of PR #47: the merchant's pages and the server read the store's language by one rule */
describe("storeDesignLanguage", () => {
  const en = { header: { storeLanguage: "en" } };
  const both = { header: { storeLanguage: "both" } };
  it("a store with its own design: that design's language, whatever the draft says", () => {
    expect(storeDesignLanguage(both, { kept: { config: en } })).toBe("both");
    expect(storeDesignLanguage(null, { kept: { config: en } })).toBe("ar");
  });
  it("a store not live yet: the draft's design, else the language kept alone in it, else Arabic", () => {
    expect(storeDesignLanguage(undefined, { kept: { config: en }, work: { config: both } })).toBe("en");
    expect(storeDesignLanguage(undefined, { language: "en" })).toBe("en");
    expect(storeDesignLanguage(undefined, { kept: { config: both }, language: "en" })).toBe("both");
    expect(storeDesignLanguage(undefined, { language: "fr" })).toBe("ar");
    expect(storeDesignLanguage(undefined, null)).toBe("ar");
  });
  it("draftLanguage: null when the draft keeps none", () => {
    expect(draftLanguage(null)).toBeNull();
    expect(draftLanguage({ kept: null, work: { config: {} } })).toBeNull();
    expect(draftLanguage({ kept: { config: {} } })).toBe("ar");
  });
});
