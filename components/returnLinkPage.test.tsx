/* The return page a paused store still opens, and the names the /return page takes (app/return, PausedReturns.tsx) */
import type { ReactElement } from "react";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import robots from "@/app/robots";
import type { PublicStoreOpen } from "./publicStore";
import { PrefsProvider } from "./Prefs";
import { APP_PAGES, isNewSlug, isStoreAddress } from "./safe";
import { PausedReturns } from "./storefront/PausedReturns";
import { PublicStore } from "@/app/[slug]/PublicStore";

const store: PublicStoreOpen = {
  status: "open", design: { theme: { primary: "#114455" } }, template: null, products: [], pages: null, freeDelivery: { on: false, min: 0 },
  setup: { name: "Rose shop", description: "", color: "#ae72ff", phone: "", slug: "rose", logo: "", pickup: false, shipping: null },
};
const paused = { status: "paused" as const, name: "Rose shop", logo: "", color: "#ae72ff", message: { en: "", ar: "" } };

const draw = (el: ReactElement) => renderToStaticMarkup(<PrefsProvider>{el}</PrefsProvider>);

describe("the /return page", () => {
  const was = process.env.SEARCH_INDEXING;
  afterEach(() => void (was === undefined ? delete process.env.SEARCH_INDEXING : (process.env.SEARCH_INDEXING = was)));
  it("is the platform's own, private page, never a store", () => {
    expect([isStoreAddress("/return"), isNewSlug("return"), APP_PAGES.has("return")]).toEqual([false, false, true]);
    process.env.SEARCH_INDEXING = "on";
    const rules = robots().rules as { disallow: string[] }[];
    for (const r of rules) expect(r.disallow).toEqual(expect.arrayContaining(["/return$", "/return?", "/return/"]));
  });
});

describe("a paused store", () => {
  it("opens its return page alone, in its own colours and language", () => {
    const html = draw(<PausedReturns store={{ ...store, onlyLang: "en" }} />);
    expect(html).toContain("--sf-primary:#114455");
    expect(html).toContain("Rose shop");
    expect(html).toContain("The store is closed for now.");
    expect(html).not.toContain("Back to the store");
    expect(html).not.toContain("العربية");
    expect(draw(<PausedReturns store={store} />)).toContain("المتجر مغلق مؤقتًا");
  });
  it("still shows only the maintenance page when nothing was asked", async () => {
    expect(draw(<PublicStore store={paused} />)).not.toContain("--sf-primary");
    /* (its return page is code of its own, so the drawing waits for it, as the server does) */
    const page = await renderToReadableStream(<PrefsProvider><PublicStore store={paused} returns={store} /></PrefsProvider>);
    await page.allReady;
    expect(await new Response(page).text()).toContain("المتجر مغلق مؤقتًا");
  });
  it("closed or not open yet, a store in one language says it in that language from the first drawing", () => {
    const ARABIC = /[؀-ۿ]/;
    for (const one of [{ ...paused, message: { en: "Back on Sunday", ar: "نعود الأحد" } }, { status: "soon" as const, name: "Rose shop" }]) {
      expect(draw(<PublicStore store={{ ...one, onlyLang: "en" }} />).replace(/<[^>]*>/g, "")).not.toMatch(ARABIC);
      expect(draw(<PublicStore store={{ ...one, onlyLang: "ar" }} />)).toMatch(ARABIC);
      expect(draw(<PublicStore store={one} />)).toMatch(ARABIC);
    }
    expect(draw(<PublicStore store={{ ...paused, message: { en: "Back on Sunday", ar: "نعود الأحد" }, onlyLang: "en" }} />)).toContain("Back on Sunday");
  });
});
