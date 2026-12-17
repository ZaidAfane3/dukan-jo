import { describe, expect, it } from "vitest";
import { coverUnderHeader, defaultConfig, drawnAt, drawnWhere, firstDrawn, homeOrder, newNewsletter, type SectionConfig, type StorefrontConfig } from "./config";
import { partUnseen } from "./sections";

/* where a block is drawn (in its place, inside the footer, or only as the welcome pop-up): the one answer the store's
   drawing, its "first block", its empty-block measuring, every link to a block (header, side menu, footer, bar,
   dropdowns, the designer's notes) and the designer's block arrows share; and the first block the store draws, which
   the designer's preview starts with too */
const signup = (extra: Record<string, unknown>, id = "n1"): SectionConfig => {
  const s = newNewsletter(id);
  return { ...s, settings: { ...s.settings, ...extra } } as SectionConfig;
};
const data = { products: [], categories: [], catList: [], isDemo: false, ratings: undefined };
const sells = { delivers: true, pickup: false, pays: [] } as unknown as Parameters<typeof partUnseen>[3];
const base = defaultConfig as StorefrontConfig;
const heroOf = base.sections.find((s) => s.type === "hero");
const cover = (id = "h1", extra: Partial<SectionConfig> = {}): SectionConfig => {
  if (!heroOf) throw new Error("no hero in the default design");
  return { ...heroOf, id, ...extra, settings: { ...heroOf.settings, fullWidth: true, layout: "banner" } } as SectionConfig;
};
const withBlocks = (sections: SectionConfig[]) => ({ ...base, nav: { ...base.nav, style: "links" }, sections }) as StorefrontConfig;

describe("drawnWhere", () => {
  it("a home sign-up inside the footer is drawn in the footer, a welcome one only as the pop-up", () => {
    expect(drawnWhere(signup({}), true)).toBe("home");
    expect(drawnWhere(signup({ inFooter: true }), true)).toBe("footer");
    expect(drawnWhere(signup({ welcome: true }), true)).toBe("popup");
    expect(drawnWhere(signup({ welcome: true, inFooter: true }), true)).toBe("popup");
  });
  it("a page's own sign-up is drawn in its place whatever its switches say", () => {
    expect(drawnWhere(signup({ inFooter: true }), false)).toBe("home");
    expect(drawnWhere(signup({ welcome: true }), false)).toBe("home");
  });
});

describe("partUnseen (a link to the block leads nowhere for customers)", () => {
  it("a footer sign-up is seen (a link to it goes to the footer); a pop-up or a switched-off one is not", () => {
    expect(partUnseen(signup({ inFooter: true }), data, "en", sells, "", true)).toBe(false);
    expect(partUnseen(signup({}), data, "en", sells, "", true)).toBe(false);
    expect(partUnseen(signup({ welcome: true }), data, "en", sells, "", true)).toBe(true);
    expect(partUnseen({ ...signup({}), visible: false }, data, "en", sells, "", true)).toBe(true);
  });
  it("on a page's blocks a welcome sign-up is drawn in place, so a link to it leads there", () => {
    expect(partUnseen(signup({ welcome: true }), data, "en", sells, "", false)).toBe(false);
    expect(partUnseen(signup({ inFooter: true }), data, "en", sells, "", false)).toBe(false);
  });
});

describe("firstDrawn and coverUnderHeader", () => {
  it("a footer sign-up or pop-up first in the list is not the page's first block", () => {
    expect(coverUnderHeader(withBlocks([signup({ inFooter: true }), cover()]), false)).toBe(true);
    expect(coverUnderHeader(withBlocks([signup({ welcome: true }), cover()]), false)).toBe(true);
    expect(coverUnderHeader(withBlocks([signup({}), cover()]), false)).toBe(false);
  });
  it("a block of the other screen size is not first, though the designer draws it (design mode)", () => {
    const phoneOnly = signup({}, "p1");
    const list = [{ ...phoneOnly, showOn: "phone" } as SectionConfig, cover()];
    expect(drawnAt(list[0], false, true)).toBe(true);
    expect(firstDrawn(list, false)?.id).toBe("h1");
    expect(firstDrawn(list, true)?.id).toBe("p1");
    expect(coverUnderHeader(withBlocks(list), false)).toBe(true);
    expect(coverUnderHeader(withBlocks(list), true)).toBe(false);
  });
  it("a block the store leaves out for showing nothing is not first", () => {
    const list = [signup({}, "e1"), cover()];
    const empty = (s: SectionConfig) => s.id === "e1";
    expect(firstDrawn(list, false, empty)?.id).toBe("h1");
    expect(coverUnderHeader(withBlocks(list), false, empty)).toBe(true);
    expect(coverUnderHeader(withBlocks(list), undefined, empty)).toBe(true);
  });
});

describe("homeOrder (the designer's preview starts with the store's first block)", () => {
  it("the pop-up's stand-in before the first block is drawn right after it", () => {
    const list = [signup({ welcome: true }, "w1"), cover(), signup({}, "n2")];
    const first = firstDrawn(list, false)?.id;
    expect(homeOrder(list, first).map((s) => s.id)).toEqual(["h1", "w1", "n2"]);
  });
  it("stand-ins of an empty block and of the other screen size follow the first block too; the rest keep their order", () => {
    const list = [signup({}, "e1"), { ...signup({}, "p1"), showOn: "phone" } as SectionConfig, cover(), signup({ inFooter: true }, "f1"), signup({}, "n2")];
    const first = firstDrawn(list, false, (s) => s.id === "e1")?.id;
    expect(homeOrder(list, first).map((s) => s.id)).toEqual(["h1", "e1", "p1", "f1", "n2"]);
  });
  it("unchanged when the first block already leads, or nothing is drawn", () => {
    const list = [cover(), signup({ welcome: true }, "w1")];
    expect(homeOrder(list, "h1")).toBe(list);
    expect(homeOrder(list, undefined)).toBe(list);
    const none = [signup({ welcome: true }, "w1"), { ...cover(), visible: false } as SectionConfig];
    expect(firstDrawn(none, false)).toBeUndefined();
    expect(homeOrder(none, firstDrawn(none, false)?.id)).toBe(none);
  });
});
