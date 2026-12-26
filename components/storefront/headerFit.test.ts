/* The header's links go under the name only when they do not fit beside it (headerFit.ts), and the first page's script
   can run on its own */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fitHeader, HEADER_FIT_SCRIPT, phoneRoom } from "./headerFit";

type Css = Record<string, string>;
class El {
  parentElement: El | null = null;
  attrs = new Map<string, string>();
  scrollWidth: number;
  constructor(public tagName: string, public offsetWidth: number, public css: Css = {}, public children: El[] = [], public spot = false) {
    this.scrollWidth = offsetWidth;
    for (const c of children) c.parentElement = this;
  }
  get clientWidth() { return this.offsetWidth; }
  get offsetHeight() { return 40; }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  removeAttribute(k: string) { this.attrs.delete(k); }
  querySelector(q: string): El | null {
    if (q === "[data-bar]") return this.children.find((c) => c.attrs.has("data-bar") || c.querySelector(q)) ?? null;
    for (const c of this.children) {
      if (q === ".truncate" ? c.css.textOverflow === "ellipsis" : c.spot) return c;
      const in_ = c.querySelector(q);
      if (in_) return in_;
    }
    return null;
  }
}
const row = (width: number, links: number[], { name = 60, buttons = [44, 44, 44, 44], mode = "side", nav = true } = {}) => {
  const brand = new El("A", 0, { display: "flex", columnGap: "10px" }, [new El("SPAN", 40), new El("SPAN", name, { textOverflow: "ellipsis" })], true);
  const side = new El("DIV", 0, { display: "flex", columnGap: "12px" }, [new El("BUTTON", 40), brand]);
  const mid = new El(nav ? "NAV" : "LABEL", 0, { display: "flex", columnGap: "36px" }, links.map((w) => new El("A", w)));
  const r = new El("DIV", width, { display: "grid", columnGap: "24px", paddingLeft: "32px", paddingRight: "32px" }, [side, mid, new El("DIV", 0, { display: "flex" }, buttons.map((w) => new El("BUTTON", w)))]);
  r.attrs.set("data-fit", mode);
  return r;
};
const under = (r: El) => { fitHeader(r as unknown as HTMLElement); return r.attrs.has("data-under"); };

beforeEach(() => {
  vi.stubGlobal("HTMLElement", El);
  vi.stubGlobal("getComputedStyle", (e: El) => ({ position: "static", display: "block", textOverflow: "clip", flexShrink: "1", flexDirection: "row", ...e.css }));
});
afterEach(() => vi.unstubAllGlobals());

const six = [36, 88, 90, 42, 66, 42];
it("six links fit on a computer and go under the name on a tablet", () => {
  expect(under(row(1440, six))).toBe(false);
  expect(under(row(768, six))).toBe(true);
});
it("a few links stay beside the name on a tablet", () => expect(under(row(768, [36, 88, 60]))).toBe(false));
it("a long name keeps room for its start, and is not a reason alone", () => expect(under(row(1024, [60, 60, 60], { name: 900 }))).toBe(false));
it("beside an open search box the links go under before the name is cut", () => {
  const at = (width: number, bar: boolean) => {
    const r = row(width, [60, 60, 60], { name: 140, buttons: [44, 44, 176, 44] });
    if (bar) r.children[2].children[2].attrs.set("data-bar", "");
    return under(r);
  };
  expect([at(860, false), at(860, true), at(1440, true)]).toEqual([false, true, false]);
});
it("measured again when the row grows, whatever it was before", () => {
  const r = row(768, six);
  expect(under(r)).toBe(true);
  r.offsetWidth = 1440;
  expect(under(r)).toBe(false);
});
it("the open search stays where the links were", () => {
  const r = row(1440, [], { nav: false });
  r.attrs.set("data-under", "");
  expect(under(r)).toBe(true);
});
it("the first page's script needs nothing from outside itself", () => {
  const r = row(768, six);
  vi.stubGlobal("MutationObserver", class { constructor(public go: () => void) {} observe() { this.go(); } disconnect() {} });
  /* (this row stands for the store too: it has no side column to take away) */
  Object.assign(r, { toggleAttribute() {} });
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("document", { documentElement: {}, querySelectorAll: () => [r] });
  new Function(HEADER_FIT_SCRIPT)();
  expect(r.attrs.has("data-under")).toBe(true);
});
it("a phone's header: four buttons are small in a store of one language too, and only a fifth moves the language button", () => {
  expect(phoneRoom([true, true, true, true, true])).toEqual({ tight: true, langInMenu: true });
  expect(phoneRoom([true, false, true, true, true])).toEqual({ tight: true, langInMenu: false });
  expect(phoneRoom([false, true, true, true, {}])).toEqual({ tight: true, langInMenu: false });
  expect(phoneRoom([true, false, true, true, undefined])).toEqual({ tight: false, langInMenu: false });
});
