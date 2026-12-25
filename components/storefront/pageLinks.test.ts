import { describe, expect, it } from "vitest";
import { designLinksTo, designWithCategoryRenames, withoutMegaMenu } from "./categoryLinks";
import { defaultConfig, dropPageLinks, hideDeadPageLinks, newChip, newChips, relinkPages, type StorefrontConfig } from "./config";
import { pageMissingIn, pageNotIn, pageOpensIn, pagesOpenIn, shownLangs, storeLinkLang } from "./pageLanguage";
import { keptOldAddresses, pageAtParam, pageIdOfParam } from "../pageAddress";
import { sanitizePages } from "../safeDesign";

/* Pages test 18 Dec 2026: links to a page customers can't open, and a page's old addresses */

const bi = (en: string, ar = en) => ({ en, ar });
const withLinks = (): StorefrontConfig => ({
  ...defaultConfig,
  nav: { ...defaultConfig.nav, links: [{ en: "About", ar: "من نحن", to: "page:5" }, { en: "Shop", ar: "تسوق", to: "products" }] },
  footer: { ...defaultConfig.footer, tabs: [{ id: "t1", label: bi("FAQ"), link: "page:5", visible: true }, { id: "t2", label: bi("Kept"), link: "page:6", visible: true }] },
  sections: [
    { id: "chips1", type: "chips", visible: true, settings: { items: [{ label: bi("Go"), color: "#ae72ff", link: "page:5" }, { label: bi("Stay"), color: "#ae72ff", link: "page:6" }] } },
    { id: "txt", type: "text", visible: true, settings: { title: bi("T"), body: bi("B"), align: "start", tint: false, button: bi("Read"), link: "page:5" } },
  ],
});

describe("hideDeadPageLinks", () => {
  const open = (id: number) => id === 6;
  it("leaves out list links, empties buttons and keeps the header's places", () => {
    const out = hideDeadPageLinks(withLinks(), open);
    expect(out.nav.links).toHaveLength(2);
    expect(out.nav.links[0].to).toBeUndefined();
    expect(out.nav.links[1].to).toBe("products");
    expect(out.footer.tabs?.map((t) => t.id)).toEqual(["t2"]);
    const chips = out.sections[0];
    expect(chips.type === "chips" && chips.settings.items.map((x) => x.link)).toEqual(["", "page:6"]);
    const text = out.sections[1];
    expect(text.type === "text" && [text.settings.link, text.settings.button]).toEqual(["", { en: "", ar: "" }]);
  });
  it("gives back the same design when every page opens, and works on a page's own blocks", () => {
    const cfg = withLinks();
    expect(hideDeadPageLinks(cfg, () => true)).toBe(cfg);
    const blocks = hideDeadPageLinks(cfg.sections, open);
    expect(blocks[1].type === "text" && blocks[1].settings.link).toBe("");
  });
  it("keeps a sign-up's own button", () => {
    const s = [{ id: "n", type: "newsletter", visible: true, settings: { button: bi("Join"), after: "link", link: "page:5" } }];
    const out = hideDeadPageLinks(s, open) as typeof s;
    expect(out[0].settings).toMatchObject({ button: bi("Join"), link: "" });
  });
});

describe("picture tiles and dropdown cards to a page that is gone (owner, 19 Dec 2026)", () => {
  const open = (id: number) => id === 6;
  const tile = (link: string, en: string) => ({ image: "/a.jpg", label: bi(en), link });
  const cfg = (): StorefrontConfig => ({
    ...defaultConfig,
    nav: {
      ...defaultConfig.nav,
      links: [
        {
          en: "Shop", ar: "تسوق", to: "products",
          menu: {
            kind: "links",
            links: [
              { id: "h1", label: bi("Heading"), link: "page:5", links: [{ id: "s1", label: bi("Sub"), link: "page:6" }] },
              { id: "p1", label: bi("Picture link"), link: "page:5", image: "/b.jpg" },
              { id: "p2", label: bi("Kept picture link"), link: "page:6", image: "/b.jpg" },
            ],
            cards: [{ id: "c1", image: "/c.jpg", label: bi("Gone"), link: "page:5" }, { id: "c2", image: "/c.jpg", label: bi("Kept"), link: "page:6" }],
          },
        },
      ],
    },
    sections: [
      { id: "tiles1", type: "tiles", visible: true, settings: { title: bi("T"), columns: 4, items: [tile("page:5", "Gone"), tile("page:6", "Kept"), tile("products", "Shop")] } },
      { id: "tiles2", type: "tiles", visible: true, settings: { title: bi("T"), columns: 4, items: [tile("page:5", "Gone")] } },
      { id: "slides1", type: "slides", visible: true, settings: { slides: [{ image: "/s.jpg", link: "page:5" }] } } as unknown as StorefrontConfig["sections"][number],
    ],
  });
  it("leaves out a tile and a dropdown card or picture link whose page is gone, keeps the others", () => {
    const out = hideDeadPageLinks(cfg(), open);
    const t1 = out.sections[0];
    expect(t1.type === "tiles" && t1.settings.items.map((x) => x.label.en)).toEqual(["Kept", "Shop"]);
    const t2 = out.sections[1];
    expect(t2.type === "tiles" && t2.settings.items).toEqual([]);
    const menu = out.nav.links[0].menu;
    expect(menu?.cards?.map((c) => c.id)).toEqual(["c2"]);
    /* a column heading with links under it stays (its own link goes), its live sub-link stays */
    expect(menu?.links?.map((l) => [l.id, l.link])).toEqual([["h1", ""], ["p2", "page:6"]]);
    expect(menu?.links?.[0].links?.map((l) => l.id)).toEqual(["s1"]);
  });
  it("still keeps a slide, only without its link", () => {
    const out = hideDeadPageLinks(cfg(), open);
    expect((out.sections[2].settings as { slides: { image: string; link: string }[] }).slides).toEqual([{ image: "/s.jpg", link: "" }]);
  });
  it("deleting the page in the designer keeps his tile and card leading to it, so customers still don't get them", () => {
    const found: { en: string; ar: string }[] = [];
    const out = dropPageLinks(cfg(), 5, found);
    const t1 = out.sections[0];
    expect(t1.type === "tiles" && t1.settings.items.map((x) => x.link)).toEqual(["page:5", "page:6", "products"]);
    const menu = out.nav.links[0].menu;
    expect(menu?.cards?.map((c) => c.link)).toEqual(["page:5", "page:6"]);
    expect(menu?.links?.find((l) => l.id === "p1")?.link).toBe("page:5");
    /* the heading's own link still goes, and the slide keeps showing with none */
    expect(menu?.links?.find((l) => l.id === "h1")?.link).toBe("");
    expect((out.sections[2].settings as { slides: { link: string }[] }).slides[0].link).toBe("");
    expect(found.map((b) => b.en)).toContain("Gone");
    const shown = hideDeadPageLinks(out, open);
    const t = shown.sections[0];
    expect(t.type === "tiles" && t.settings.items.map((x) => x.label.en)).toEqual(["Kept", "Shop"]);
    expect(shown.nav.links[0].menu?.cards?.map((c) => c.id)).toEqual(["c2"]);
  });
  it("leaves a tile he made with no link as it is", () => {
    const s = [{ id: "t", type: "tiles", visible: true, settings: { title: bi("T"), columns: 4, items: [tile("", "Mine")] } }];
    expect(hideDeadPageLinks(s, open)).toBe(s);
  });
});

describe("new coloured buttons (owner, 19 Dec 2026)", () => {
  it("start with no link, so they stay hidden until he picks where each goes", () => {
    const s = newChips("chips");
    expect(s.type === "chips" && s.settings.items.map((x) => x.link)).toEqual(["", "", "", ""]);
    expect(newChip(4, "k").link).toBe("");
  });
});

describe("a page with no title in a language (owner, 19 Dec 2026)", () => {
  const page = (title: Partial<Record<"en" | "ar", string>>) => ({ title });
  it("is not in that language at all, either way, whatever text it has", () => {
    expect(pageNotIn(page({ ar: "من نحن" }), "en")).toBe(true);
    expect(pageNotIn(page({ ar: "من نحن" }), "ar")).toBe(false);
    expect(pageNotIn(page({ en: "About" }), "ar")).toBe(true);
    expect(pageNotIn({ title: { ar: "من نحن" }, content: { en: "Text" } } as { title: { ar: string } }, "en")).toBe(true);
    expect(pageNotIn(page({ ar: "من نحن", en: "  " }), "en")).toBe(true);
  });
  it("is in a language where it has a title", () => {
    expect(pageNotIn(page({ ar: "من نحن", en: "About" }), "en")).toBe(false);
    expect(pageNotIn(page({ ar: "من نحن", en: "About" }), "ar")).toBe(false);
  });
  it("never counts a policy Bastah writes", () => {
    expect(pageNotIn({ ...page({ ar: "سياسة" }), auto: true }, "en")).toBe(false);
  });
});

describe("one rule for every reader of a page's language (review 19 Dec 2026)", () => {
  const about = { id: 5, published: true, title: { ar: "من نحن", en: "" }, content: { ar: "نص", en: "" } };
  const both = { id: 6, published: true, title: { ar: "الشحن", en: "Shipping" } };
  const policy = { id: 7, published: true, auto: true, title: { ar: "سياسة الإرجاع", en: "" } };
  it("the server's first drawing gets the same pages the browser opens, in a store in one language too", () => {
    /* a store switched to English only keeps an Arabic-only page: not found on the server as in the browser */
    expect((pagesOpenIn([about, both, policy], "en") as { id: number }[]).map((p) => p.id)).toEqual([6, 7]);
    expect((pagesOpenIn([about, both, policy], "ar") as { id: number }[]).map((p) => p.id)).toEqual([5, 6, 7]);
    expect(pagesOpenIn(null, "en")).toBeNull();
    expect(pageOpensIn(about, "en")).toBe(false);
    expect(pageOpensIn(about, "ar")).toBe(true);
  });
  it("the designer names the store's language a page has no title in (none for a page in all of them)", () => {
    expect(pageMissingIn(about, shownLangs("both"))).toBe("en");
    expect(pageMissingIn(about, shownLangs("ar"))).toBeNull();
    expect(pageMissingIn(about, shownLangs("en"))).toBe("en");
    expect(pageMissingIn({ title: { en: "About" } }, shownLangs("both"))).toBe("ar");
    expect(pageMissingIn(both, shownLangs("both"))).toBeNull();
    expect(pageMissingIn(policy, shownLangs("both"))).toBeNull();
  });
});

describe("the language a store link keeps (checkout policies in a new tab, review 19 Dec 2026)", () => {
  it("a store in both languages shown in English keeps ?lang=en, as its canonical addresses do", () => {
    expect(storeLinkLang("en", undefined, false)).toBe("en");
    expect(storeLinkLang("en", undefined, true)).toBe("en");
  });
  it("Arabic keeps the bare address, unless the address itself names a language", () => {
    expect(storeLinkLang("ar", undefined, false)).toBeUndefined();
    expect(storeLinkLang("ar", undefined, true)).toBe("ar");
  });
  it("a store in one language never names one (it is drawn in it whatever the address says)", () => {
    expect(storeLinkLang("en", "en", true)).toBeUndefined();
    expect(storeLinkLang("ar", "ar", true)).toBeUndefined();
  });
});

describe("relinkPages", () => {
  it("leaves a link to his own deleted or hidden page as it is (customers don't see it), still leads sample pages", () => {
    const cfg = withLinks();
    expect(relinkPages(cfg, [{ id: 6, title: bi("Kept") }])).toBe(cfg);
    const sample = { ...cfg, nav: { ...cfg.nav, links: [{ en: "FAQ", ar: "FAQ", to: "page:9101" }] } };
    expect(relinkPages(sample, [{ id: 6, title: bi("FAQ") }]).nav.links[0].to).toBe("page:6");
  });
});

describe("old page addresses", () => {
  it("keeps the address a page leaves, newest first, never its own", () => {
    expect(keptOldAddresses("about", "story", [])).toEqual(["about"]);
    expect(keptOldAddresses("story", "about", ["about", "x1"])).toEqual(["story", "x1"]);
    expect(keptOldAddresses(undefined, "about")).toEqual([]);
    expect(keptOldAddresses("a1", "a1", ["b1"])).toEqual(["b1"]);
  });
  it("opens the page by an old address, its own address winning", () => {
    const pages = [{ id: 1, address: "story", was: ["about"] }, { id: 2, address: "faq" }];
    expect(pageIdOfParam("about", pages)).toBe(1);
    expect(pageAtParam("about", pages)).toEqual({ kind: "moved", id: 1, to: "story" });
    expect(pageAtParam("story", pages)).toEqual({ kind: "page", id: 1 });
    expect(pageAtParam("1", pages)).toEqual({ kind: "page", id: 1 });
    expect(pageAtParam("3", pages)).toEqual({ kind: "none" });
    expect(pageAtParam("gone", pages)).toEqual({ kind: "none" });
    expect(pageIdOfParam("faq", [{ id: 1, was: ["faq"] }, { id: 2, address: "faq" }])).toBe(2);
    expect(pageAtParam("old", [{ id: 4, was: ["old"] }])).toEqual({ kind: "moved", id: 4, to: "4" });
  });
  it("sanitizePages keeps valid old addresses no page has as its own, once", () => {
    const out = sanitizePages([
      { id: 1, title: bi("A"), address: "story", was: ["about", "faq", "1", "about", "BAD!"] },
      { id: 2, title: bi("B"), address: "faq", was: ["about"] },
    ]) as { id: number; was?: string[] }[];
    expect(out[0].was).toEqual(["about"]);
    expect(out[1].was).toBeUndefined();
  });
});

/* The button on the picture beside a row of products (collection.photoButton) is a button like the others */
describe("the button on the picture beside products", () => {
  const beside = (photoLink: string): StorefrontConfig => ({
    ...defaultConfig,
    sections: [
      { id: "grid", type: "products", visible: true, settings: { ...(defaultConfig.sections.find((s) => s.type === "products")!.settings as object) } } as StorefrontConfig["sections"][number],
      { id: "side", type: "collection", visible: true, settings: { title: bi("Picked"), productIds: [], count: 4, columns: 2, photo: "/a.jpg", photoTitle: bi("For him"), photoButton: bi("View all"), photoLink } },
    ],
  });
  const side = (c: StorefrontConfig) => c.sections[1].settings as { photoLink?: string; photoButton?: { en: string; ar: string } };

  it("goes away for customers when its page can't be opened, and stays when it can", () => {
    expect(side(hideDeadPageLinks(beside("page:77"), () => false))).toMatchObject({ photoLink: "", photoButton: { en: "", ar: "" } });
    const kept = beside("page:77");
    expect(hideDeadPageLinks(kept, () => true)).toBe(kept);
  });
  it("is counted by its own words and loses its link when the page is deleted", () => {
    const found: { en: string; ar: string }[] = [];
    expect(side(dropPageLinks(beside("page:77"), 77, found))).toMatchObject({ photoLink: "", photoButton: bi("View all") });
    expect(found).toEqual([bi("View all")]);
  });
  it("leads from a theme's sample page to the store's products", () => {
    expect(side(relinkPages(beside("page:9264"), [])).photoLink).toBe("grid");
  });
  it("follows a renamed category, and is a plain link with Diwan's switch off", () => {
    const r = new Map([["أحذية", "Shoes"]]);
    expect(side(designWithCategoryRenames(beside("cat:أحذية"), r)).photoLink).toBe("cat:Shoes");
    expect(side(withoutMegaMenu(beside("cat:أحذية"))).photoLink).toBe("grid");
    expect(designLinksTo(beside("cat:أحذية"), (l) => l === "cat:أحذية", "en")).toEqual({ names: ["View all"], count: 1 });
  });
});
