import { describe, expect, it } from "vitest";
import { defaultConfig, hideDeadPageLinks, relinkPages, type StorefrontConfig } from "./config";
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
