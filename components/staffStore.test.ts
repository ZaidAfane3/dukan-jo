/* The starter template and Diwan's themes in the designer: nothing of the merchant signed in here is read or written. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadDiscounts, loadFreeDelivery } from "./freeDeliveryStore";
import { load, loadSaved, saveSavedPages } from "./InfoPages";
import { canSendPictures } from "./media";
import { accountPhone, loadSetup } from "./setup";
import { cleanCoupon, cleanProduct, type Coupon, type Product } from "./records";
import { staffStorePage } from "./staffStore";
import { putSlot } from "./store/now";
import { sendTemplate } from "./storefront/storage";
import { defaultConfig } from "./storefront/config";
import { buildStoreData, readProducts } from "./storefront/useStoreData";

const page = { id: 7, type: 0, published: true, footer: true, title: { en: "About", ar: "من نحن" }, content: { en: "x", ar: "x" }, created: 1 };
function at(address: string) {
  const kept: Record<string, string> = {
    "seen-pages": JSON.stringify([page]),
    "seen-setup": JSON.stringify({ name: "Lina Shop", description: "", color: "#112233", phone: "790000000", slug: "lina", done: [true] }),
  };
  const store = { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v), removeItem: () => {} };
  const location = new URL(address, "https://bastah.test");
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", { ...store, getItem: (k: string) => (k === "seen-account-phone" ? "791234567" : null) });
  vi.stubGlobal("window", { location, localStorage: store, setTimeout: () => 0, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true });
  return kept;
}
/* his products and discounts, as his pages know them */
const mug = [cleanProduct({ id: 1, name: "Mug", price: 5, quantity: 2 }) as Product];
putSlot("products", { state: "ready", value: mug, shown: mug });
putSlot("discounts", { state: "ready", value: [cleanCoupon({ id: "f", method: "auto", dtype: "ship", kind: "shipping", name: "Free delivery", minOrder: 30 }) as Coupon] });
afterEach(() => vi.unstubAllGlobals());

describe("a page of Bastah's own design", () => {
  for (const address of ["/design?template=1", "/design?catalog=my-theme", "/store?starter=1&now=1", "/store?original=1"]) {
    it(`${address}: the merchant's pages, setup and products are not there`, () => {
      const kept = at(address);
      expect(staffStorePage()).toBe(true);
      expect([load(), loadSaved(), loadSetup(), accountPhone(), readProducts()]).toEqual([[], [], null, "", []]);
      expect([loadDiscounts(), loadFreeDelivery().on]).toEqual([[], false]);
      const shown = JSON.stringify(buildStoreData("en", true));
      for (const his of ["Lina", "112233", "lina", "79", "About", "Mug"]) expect(shown).not.toContain(his);
      const was = kept["seen-pages"];
      expect(saveSavedPages([])).toBe(false);
      expect(kept["seen-pages"]).toBe(was);
    });
  }

  it("the merchant's own pages keep them all", () => {
    for (const address of ["/design", "/design?theme=mada", "/preview?now=1", "/store"]) {
      at(address);
      expect(staffStorePage(), address).toBe(false);
      expect(loadSaved()).toHaveLength(1);
      expect(loadSetup()?.name).toBe("Lina Shop");
      expect(loadFreeDelivery()).toMatchObject({ on: true, min: 30 });
      expect(buildStoreData("en", false).products).toHaveLength(1);
    }
  });
});

describe("a picture in Bastah's own design", () => {
  const file = "/media/AAAAAAAAAAAAAAAAAAAAAAAA";

  it("can be sent with no merchant signed in", () => {
    at("/design?template=1");
    expect(canSendPictures()).toBe(true);
    at("/design");
    expect(canSendPictures()).toBe(false);
  });

  it("a background only this browser has is not saved by its name when it could not be sent", async () => {
    at("/design?template=1");
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, o: { body: string }) => (asked.push(o.body), Response.json({ result: "ok", version: "v" })));
    vi.doMock("./storefront/mediaStore", () => ({ getMedia: async () => new Blob(["x"]) }));
    const media = await import("./media");
    const kept = vi.spyOn(media, "picturesOutOf");
    kept.mockImplementation(async (_k, v) => v);
    const design = (m: string) => ({ ...defaultConfig, pageBackground: { ...defaultConfig.pageBackground, kind: "image" as const, media: m } });
    expect(await sendTemplate(design("bg-abc"), "")).toEqual({ ok: false });
    expect(asked).toEqual([]);
    kept.mockImplementation(async (_k, v) => v.replace("bg-abc", file));
    expect(await sendTemplate(design("bg-abc"), "")).toEqual({ ok: true, version: "v" });
    expect(asked[0]).toContain(file);
    kept.mockRestore();
    vi.doUnmock("./storefront/mediaStore");
  });
});
