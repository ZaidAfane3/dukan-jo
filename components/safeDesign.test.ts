/* Edge cases of the store design and pages cleaners (components/safeDesign.ts), sizes order (sizeOrder.ts) and a page's
   readable address (pageAddress.ts): script-like words and links, odd pictures and colours, junk and very many pages,
   Arabic text. */
import { describe, expect, it } from "vitest";
import { isPageAddress, keptPageAddress, pageAddressProblem, pageIdOfParam, typedPageAddress } from "./pageAddress";
import { cleanRich, cleanWords, safeDesignColor, safeDesignLink, safePicture, sanitizeDesign, sanitizePages, withoutTags } from "./safeDesign";
import { sizeOrder, sortSizes } from "./sizeOrder";

describe("words of the store", () => {
  it("withoutTags: anything shaped like an HTML tag goes, even nested; '<3' and 'a < b' stay", () => {
    expect(withoutTags("<scr<b>ipt>alert(1)</script>")).toBe("alert(1)");
    expect(withoutTags("<img src=x onerror=alert(1)>hi")).toBe("hi");
    expect(withoutTags("<!-- x -->y")).toBe("y");
    expect(withoutTags("a < b <3")).toBe("a < b <3");
  });
  it("cleanWords: no control or direction-override characters, numbers as text, cut to its limit", () => {
    expect(cleanWords("a‮b\tc\r\nd", 100)).toBe("ab c\nd");
    expect(cleanWords("مرحبا 🌸‏", 100)).toBe("مرحبا 🌸‏");
    expect(cleanWords(5, 10)).toBe("5");
    expect(cleanWords(NaN, 10)).toBeUndefined();
    expect(cleanWords({}, 10)).toBeUndefined();
    expect(cleanWords("x".repeat(1000), 10)).toHaveLength(10);
  });
});

describe("links, pictures and colours in a design", () => {
  it("safeDesignLink refuses script and data links in every spelling", () => {
    for (const bad of ["javascript:alert(1)", "JAVASCRIPT:x", "java\nscript:alert(1)", "java\tscript:x", "vbscript:x", "data:text/html,<script>", "https://u:p@x.com", "page:-5", "cat:", "cat:<b>", "  "]) {
      expect(safeDesignLink(bad), bad).toBe("");
    }
    expect(safeDesignLink(5)).toBeUndefined();
  });
  it("safeDesignLink keeps the store's own kinds of link", () => {
    expect(safeDesignLink("page:5")).toBe("page:5");
    expect(safeDesignLink("PRODUCT:12")).toBe("product:12");
    expect(safeDesignLink("cat:Women's")).toBe("cat:Women's");
    expect(safeDesignLink("cat:فساتين")).toBe("cat:فساتين");
    expect(safeDesignLink("hero")).toBe("hero");
    expect(safeDesignLink("mailto:a@b.co")).toBe("mailto:a@b.co");
    expect(safeDesignLink("tel:+962791234567")).toBe("tel:+962791234567");
    expect(safeDesignLink("0791234567")).toBe("0791234567");
    expect(safeDesignLink("//evil.com")).toBe("https://evil.com/");
  });
  it("safePicture: picture data (never SVG) or the site's own files only", () => {
    expect(safePicture("/demo/a.png")).toBe("/demo/a.png");
    for (const bad of ["data:image/svg+xml;base64,AA", "//evil.com/a.png", "https://evil.com/a.png", "/a.png) ; background:url(x)", "javascript:x", "/../a.png"]) expect(safePicture(bad), bad).toBe("");
    expect(safePicture(5)).toBeUndefined();
  });
  it("safeDesignColor: only colour codes and simple gradients, never url()", () => {
    expect(safeDesignColor("#abc")).toBe("#aabbcc");
    expect(safeDesignColor("linear-gradient(90deg, #000000, #ffffff)")).toBe("linear-gradient(90deg, #000000, #ffffff)");
    expect(safeDesignColor("")).toBe("");
    for (const bad of ["red", "linear-gradient(90deg, #000000, url(x))", "#abcd", "expression(alert(1))"]) expect(safeDesignColor(bad), bad).toBeUndefined();
  });
  it("sanitizeDesign never throws and drops what is not a design", () => {
    for (const v of [null, undefined, [], "x", 5, { sections: "x", nav: 5, footer: [] }]) expect(sanitizeDesign(v)).toEqual({});
  });
  it("cleanRich: only paragraphs, headings and lists, links only to safe places", () => {
    const doc = cleanRich([
      { k: "p", r: [{ t: "<b>Hi</b>", b: true, href: "javascript:alert(1)" }] },
      { k: "script", r: [{ t: "x" }] },
      { k: "ul", li: [{ r: [{ t: "one" }] }, "junk"] },
    ]);
    expect(doc).toEqual([{ k: "p", r: [{ t: "Hi", b: true }] }, { k: "ul", li: [{ r: [{ t: "one" }] }] }]);
    expect(cleanRich("x")).toBeUndefined();
  });
});

describe("the store's own pages", () => {
  it("sanitizePages: junk entries go, ids are numbers, a readable address is kept by the first page only", () => {
    const out = sanitizePages([
      { id: 1, title: "<script>x</script>عن المتجر", address: "about" },
      { id: 2, address: "about" },
      { id: "3", address: "home" },
      { id: "x" },
      null,
      5,
      { id: 5, type: 9, published: "no", footer: "yes", content: { en: 5, ar: ["x"] } },
    ]) as Record<string, unknown>[];
    expect(out.map((p) => p.id)).toEqual([1, 2, 3, 5]);
    expect(out[0]).toMatchObject({ title: { en: "xعن المتجر", ar: "xعن المتجر" }, address: "about" });
    expect(out[1]).not.toHaveProperty("address");
    expect(out[2]).not.toHaveProperty("address");
    expect(out[3]).toMatchObject({ type: 0, published: true, footer: false, content: { en: "5", ar: "" } });
  });
  it("sanitizePages: not a list is undefined; at most 200 pages", () => {
    for (const v of [null, {}, "x"]) expect(sanitizePages(v)).toBeUndefined();
    expect(sanitizePages([])).toEqual([]);
    expect(sanitizePages(Array.from({ length: 500 }, (_, i) => ({ id: i })))).toHaveLength(200);
  });
  it("page addresses: typed, kept, refused", () => {
    expect(typedPageAddress("About Us!! مرحبا__x")).toBe("about-us-x");
    expect(typedPageAddress("x".repeat(100))).toHaveLength(40);
    expect(keptPageAddress("--a--")).toBe("a");
    expect(pageAddressProblem("", [], "new")).toBeNull();
    expect(pageAddressProblem("a", [], "new")).toBe("short");
    expect(pageAddressProblem("123", [], "new")).toBe("digits");
    expect(pageAddressProblem("cart", [], "new")).toBe("reserved");
    expect(pageAddressProblem("about", [{ id: 2, address: "about" }], 3)).toBe("taken");
    expect(pageAddressProblem("about", [{ id: 2, address: "about" }], 2)).toBeNull();
    expect(isPageAddress("a-")).toBe(false);
    expect(isPageAddress("ab")).toBe(true);
    expect(isPageAddress(12)).toBe(false);
  });
  it("pageIdOfParam: a number or a readable address, any case", () => {
    expect(pageIdOfParam("ABOUT", [{ id: 7, address: "about" }])).toBe(7);
    expect(pageIdOfParam("17", [])).toBe(17);
    for (const v of [null, undefined, "", "nope", "9".repeat(17), "1e3"]) expect(pageIdOfParam(v, [{ id: 7, address: "about" }])).toBeNull();
  });
});

describe("sizes order (smallest first: owner decision)", () => {
  const names = (l: string[]) => sortSizes(l.map((name) => ({ name }))).map((s) => s.name);
  it("letter sizes XS..4XL, XXL and 2XL alike, any case; a named size stays where it was", () => {
    expect(names(["XL", "S", "One size", "M", "XS", "2XL", "xxl", "L"])).toEqual(["XS", "S", "One size", "M", "L", "XL", "2XL", "xxl"]);
  });
  it("number sizes, Arabic digits and a decimal comma", () => {
    expect(names(["44", "٣٨", "40,5", "40"])).toEqual(["٣٨", "40", "40,5", "44"]);
  });
  it("numbers and letters each keep their own places", () => {
    expect(names(["M", "36", "S", "34"])).toEqual(["S", "34", "M", "36"]);
  });
  it("empty, one, blank names: nothing moves (and the same list comes back)", () => {
    const one = [{ name: "M" }];
    expect(sortSizes(one)).toBe(one);
    expect(sizeOrder([])).toEqual([]);
    expect(sizeOrder([{ name: "" }, { name: "  " }])).toEqual([0, 1]);
  });
  it("biggest first when asked", () => {
    expect(sizeOrder([{ name: "S" }, { name: "L" }, { name: "M" }], false)).toEqual([1, 2, 0]);
  });
});
