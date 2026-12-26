/* What the merchant switched off in his design never leaves the server for a visitor (storefront/shownDesign.ts), and
   the store is drawn exactly as from the whole design. */
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "@/components/Prefs";
import { StorefrontTheme } from "@/components/storefront/StorefrontTheme";
import { VisitorStoreContext } from "@/components/storefront/visitorStore";
import { visitorDesign } from "@/components/storefront/storage";
import { defaultConfig, newNewsletter, newTextSection } from "@/components/storefront/config";
import { shownDesign } from "@/components/storefront/shownDesign";
import { sanitizeDesign } from "@/components/safeDesign";
import type { PublicStoreOpen } from "@/components/publicStore";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }), usePathname: () => "/s", useSearchParams: () => new URLSearchParams() }));
vi.mock("./settings", async () => {
  const { SETTING_DEFAULTS } = await import("@/components/diwan/platformSettings");
  return { readSetting: async (k: keyof typeof SETTING_DEFAULTS) => SETTING_DEFAULTS[k], readSettings: async () => SETTING_DEFAULTS };
});
const { shapePublicStore } = await import("./publicStore");

const w = (t: string) => ({ en: t, ar: t });
const off = { id: "promo", type: "text", visible: false, settings: { title: w("SECRET-a"), body: w("SECRET-b"), image: "/media/SECRET-c" } };
const on = { ...newTextSection("shown"), settings: { ...newTextSection("shown").settings, title: w("OPEN-1"), body: w("OPEN-2") } };
const signup = (id: string, visible: boolean, t: string, more: object) => ({ ...newNewsletter(id), visible, settings: { ...newNewsletter(id).settings, title: w(t), ...more } });
const popup = { title: w("SECRET-d"), text: w("SECRET-e"), button: w("x"), background: "", accent: "" };
const design = {
  ...defaultConfig,
  nav: { ...defaultConfig.nav, style: "links", links: [{ ...w("To promo"), to: "promo" }, { ...w("To shown"), to: "shown" }] },
  announcement: { show: false, motion: "ticker", seconds: 7, messages: [{ text: w("SECRET-f"), link: "", color: "#112233", textColor: "" }], links: [{ text: w("SECRET-g"), link: "shown" }] },
  sections: [off, on, signup("foot", true, "OPEN-3", { inFooter: true, after: "message", popup }), signup("welcome", false, "SECRET-h", { welcome: true }), ...defaultConfig.sections, { id: "rev", type: "reviews", visible: true, settings: { title: w("R"), source: "ratings", items: [{ name: "SECRET-i", text: "SECRET-j", stars: 5 }] } }],
  pageBlocks: { product: [{ ...off, id: "p1" }], category: [on] },
  drawer: { items: [{ kind: "categories", visible: true }, { kind: "custom", visible: true, title: w("OPEN-4") }, { kind: "pages", visible: false, title: w("SECRET-k") }], custom: [{ id: "a", label: w("SECRET-l"), link: "shown", visible: false }, { id: "b", label: w("OPEN-5"), link: "shown", visible: true }, { id: "c", label: w("OPEN-6"), link: "promo", visible: true }] },
  footer: {
    ...defaultConfig.footer, email: "SECRET-m@example.test", address: w("SECRET-n"), telegram: "SECRET-o", about: w("OPEN-7"),
    tabs: [{ id: "t", label: w("SECRET-p"), link: "shown", visible: false }, { id: "u", label: w("OPEN-8"), link: "shown", visible: true }],
    certificate: { kind: "other", number: "SECRET-q", url: "", logo: "", label: "SECRET-r" },
    columns: [{ id: "contact", kind: "contact", visible: false }, { id: "licenses", kind: "licenses", visible: false }, { id: "own", kind: "custom", visible: false, title: w("SECRET-s"), links: [{ id: "z", label: w("SECRET-t"), link: "shown", visible: true }] }, { id: "own2", kind: "custom", visible: true, title: w("OPEN-9"), links: [{ id: "y", label: w("SECRET-u"), link: "shown", visible: false }, { id: "x", label: w("OPEN-10"), link: "shown", visible: true }] }],
  },
};
const page = { id: 5, type: 0, published: true, footer: true, title: w("Page"), content: w("Text"), sections: [{ ...off, id: "x1", settings: { title: w("SECRET-v"), body: w("") } }, on] };
const shape = async (d: unknown) => {
  const shop = { account_id: "1", name: "S", slug: "s", color: "#ae72ff", status: "active", paused: false, published: true };
  const data = new Map([["seen-setup", JSON.stringify({ name: "S", slug: "s", pickup: true, pays: ["cash"], phone: "" })], ["seen-pages", JSON.stringify([page])], ["seen-products", JSON.stringify([{ id: 1, name: "Oud", price: 5, quantity: 3 }])]]);
  if (d) data.set("seen-storefront", JSON.stringify(d));
  return (await shapePublicStore(shop, data, async () => design)) as PublicStoreOpen;
};

describe("what is switched off stays on the server", () => {
  it("none of it is sent, and everything shown is", async () => {
    for (const d of [design, null]) {
      const sent = JSON.stringify(await shape(d));
      expect(sent.match(/SECRET-\w/g)).toBeNull();
      for (let i = 1; i <= 10; i++) expect(sent).toContain(`OPEN-${i}`);
    }
  });

  it("a hidden block keeps its place and id, so a link to it is still one to a block nobody sees", async () => {
    const list = ((await shape(design)).design as typeof defaultConfig).sections;
    expect(list.map((s) => s.id)).toEqual(design.sections.map((s) => s.id));
    expect(list[0]).toEqual({ id: "promo", type: "text", visible: false, settings: {} });
  });

  it("switched on again, all of it is sent", () => {
    const all = JSON.stringify(shownDesign(sanitizeDesign({ ...design, announcement: { ...design.announcement, show: true }, sections: [{ ...off, visible: true }] })));
    for (const x of ["a", "b", "f", "g"]) expect(all).toContain(`SECRET-${x}`);
  });

  it("the saved design itself is left as it was", () => {
    const saved = sanitizeDesign(design);
    const before = JSON.stringify(saved);
    shownDesign(saved);
    expect(JSON.stringify(saved)).toBe(before);
  });
});

it("the store looks the same drawn from what is sent as from the whole design", async () => {
  const store = await shape(design);
  const draw = (own: unknown, pages: unknown[] | null, width: number, lang: "ar" | "en", view?: object) =>
    renderToString(
      <PrefsProvider>
        <VisitorStoreContext.Provider value={{ ...store, pages }}>
          <StorefrontTheme config={visitorDesign(own, null, pages, undefined)} firstWidth={width} firstLang={lang} firstView={view as never} />
        </VisitorStoreContext.Provider>
      </PrefsProvider>,
    );
  const looks = [
    design,
    { ...design, nav: { ...design.nav, style: "button" }, footer: { ...design.footer, style: "simple", showSocial: false } },
    { ...design, header: { ...defaultConfig.header, showMenu: false }, footer: { ...design.footer, showLinks: false, showContact: false, columns: undefined } },
    { ...design, announcement: { ...design.announcement, show: true, social: true }, footer: { ...design.footer, social: { ...defaultConfig.footer.social, instagram: "@shop" }, showSocial: false } },
  ];
  for (const d of looks) {
    const sent = (await shape(d)).design;
    for (const width of [390, 1100]) for (const lang of ["ar", "en"] as const) for (const view of [undefined, { product: null, page: 5, cat: null }, { product: 1, page: null, cat: null }]) {
      const whole = draw(sanitizeDesign(d), [page], width, lang, view);
      /* really drawn: the page asked for, and the footer under it */
      if (!view) expect(whole).toContain("OPEN-1");
      expect(whole).toContain("data-sf=\"footer\"");
      expect(draw(sent, store.pages, width, lang, view)).toBe(whole);
    }
  }
}, 60_000);
