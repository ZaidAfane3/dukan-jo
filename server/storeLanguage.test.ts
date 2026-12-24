/* Review round 2 of PR #47 (19 Dec 2026): before launch the server read the store's language from the published design
   only (Arabic: there is none yet) while the merchant's pages read the draft (English), so the reminders page asked an
   English store's message in Arabic only, and its English reminders went out with no message. */
import { describe, expect, it, vi } from "vitest";
import { CART_AUTO_DEFAULT } from "@/components/cartReminderRules";

vi.mock("./settings", () => ({ readSetting: async () => ({ on: true }) }));
const { storeLangOf } = await import("./storeEnglish");
const { reminderEmail } = await import("./emailWords");

/* a stand-in for the database: the store's saved keys */
const rowsOf = (keys: Record<string, unknown>) => ({
  query: async () => ({ rows: Object.entries(keys).map(([key, v]) => ({ key, value: typeof v === "string" ? v : JSON.stringify(v) })) }),
});
const en = { header: { storeLanguage: "en" } };
const both = { header: { storeLanguage: "both" } };

describe("storeLangOf: the merchant's pages' rule (storeDesignLanguage)", () => {
  it("a store not live yet: the server's copy of the draft", async () => {
    expect(await storeLangOf(rowsOf({ "seen-design-draft": { kept: { config: en }, work: null, language: null } }), "a")).toBe("en");
    expect(await storeLangOf(rowsOf({ "seen-design-draft": { language: "en" } }), "a")).toBe("en");
    expect(await storeLangOf(rowsOf({}), "a")).toBe("ar");
  });
  it("a live store: its own design, whatever the draft says", async () => {
    expect(await storeLangOf(rowsOf({ "seen-storefront": both, "seen-design-draft": { kept: { config: en }, work: null, language: null } }), "a")).toBe("both");
    /* a design that can't be read: Arabic only, as before */
    expect(await storeLangOf(rowsOf({ "seen-storefront": "{not json", "seen-design-draft": { kept: { config: en }, work: null, language: null } }), "a")).toBe("ar");
  });
});

describe("reminderEmail: never an empty message", () => {
  const base = { store: "Shop", slug: "shop", url: "https://example.com/shop", items: [{ name: "Cup", qty: 1, price: 2 }], total: 2, code: "", max: 1 };
  it("a message written only in the other language goes as he wrote it", () => {
    const auto = { ...CART_AUTO_DEFAULT, message: true, text: { ar: "رسالتي", en: "" } };
    expect(JSON.stringify(reminderEmail("en", { ...base, auto }))).toContain("رسالتي");
  });
  it("the cart's own language comes first", () => {
    const auto = { ...CART_AUTO_DEFAULT, message: true, text: { ar: "رسالتي", en: "My note" } };
    const out = JSON.stringify(reminderEmail("en", { ...base, auto }));
    expect(out).toContain("My note");
    expect(out).not.toContain("رسالتي");
  });
});
