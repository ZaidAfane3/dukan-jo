/* holdFields (saveHold.ts): what a form that closes once saved does with its fields meanwhile. No browser here: a few
   elements that know only what it asks of them. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { holdFields } from "./saveHold";

class El {
  children: El[] = [];
  attrs = new Set<string>();
  readOnly = false;
  isConnected = true;
  focused = 0;
  constructor(public kind: "box" | "text" | "tick" | "save", kids: El[] = []) {
    this.children = kids;
  }
  all(): El[] {
    return this.children.flatMap((c) => [c, ...c.all()]);
  }
  contains(x: El) {
    return x === this || this.all().includes(x);
  }
  matches(sel: string) {
    return sel.includes("data-save-state") ? this.kind === "save" : this.kind === "text";
  }
  querySelector(sel: string) {
    return this.all().find((x) => x.matches(sel)) ?? null;
  }
  hasAttribute(a: string) {
    return this.attrs.has(a);
  }
  setAttribute(a: string) {
    this.attrs.add(a);
  }
  removeAttribute(a: string) {
    this.attrs.delete(a);
  }
  focus() {
    this.focused++;
  }
}
const page = (active: El | null) => {
  const body = new El("box");
  const doc = { activeElement: active ?? body, body };
  vi.stubGlobal("document", doc);
  return doc;
};
const hold = (box: El) => holdFields(box as unknown as HTMLElement);
/* a field can't be changed: held itself, or inside something held */
const shut = (root: El, x: El): boolean => x.readOnly || [root, ...root.all()].some((e) => e.attrs.has("inert") && e.contains(x));
afterEach(() => vi.unstubAllGlobals());

it("every field and Cancel wait, the save button does not, and all of it is let go after", () => {
  const [name, tick, cancel, save] = [new El("text"), new El("tick"), new El("tick"), new El("save")];
  const form = new El("box", [new El("box", [name, tick]), new El("box", [cancel, save])]);
  page(null);
  const free = hold(form);
  expect([name, tick, cancel].map((x) => shut(form, x))).toEqual([true, true, true]);
  expect(shut(form, save)).toBe(false);
  free();
  expect([name, tick, cancel, save].some((x) => shut(form, x))).toBe(false);
});

it("the box being typed in keeps the focus, but takes no more words", () => {
  const [name, other] = [new El("text"), new El("text")];
  const form = new El("box", [new El("box", [name, other])]);
  page(name);
  const free = hold(form);
  expect(name.readOnly).toBe(true);
  expect([form, ...form.all()].some((e) => e.attrs.has("inert") && e.contains(name))).toBe(false);
  expect(shut(form, other)).toBe(true);
  free();
  expect(name.readOnly).toBe(false);
  expect(name.focused).toBe(0);
});

it("a button that lost the focus gets it back, unless it went somewhere else or is gone", () => {
  const press = new El("tick");
  const form = new El("box", [press]);
  const doc = page(press);
  const again = (then: () => void) => {
    doc.activeElement = press;
    const free = hold(form);
    doc.activeElement = doc.body;
    then();
    free();
    return press.focused;
  };
  expect(again(() => {})).toBe(1);
  expect(again(() => (doc.activeElement = new El("tick")))).toBe(1);
  expect(again(() => (press.isConnected = false))).toBe(1);
});

it("what the page itself had shut, or made read only, stays so", () => {
  const [off, fixed] = [new El("box"), new El("text")];
  off.attrs.add("inert");
  fixed.readOnly = true;
  page(fixed);
  hold(new El("box", [off, fixed]))();
  expect(off.attrs.has("inert")).toBe(true);
  expect(fixed.readOnly).toBe(true);
});

/* boxes that were left open to typing while they saved, and then closed over the words (24 Dec 2026) */
describe("Diwan's boxes while they save", () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
  it("the shared dialog holds what is in it while it is busy", () => {
    const src = read("components/diwan/dialogs.tsx");
    expect(src).toContain("const hold = useSaveHold(busy)");
    expect(src).toMatch(/<div ref=\{hold\}[^>]*>\{children\}<\/div>/);
  });
  it("so does the panel of a store's actions (payment, plan, suspend, 2-step code)", () => {
    const src = read("app/diwan/(console)/shops/[id]/page.tsx");
    expect(src).toContain("useSaveHold<HTMLElement>(busy)");
    expect(src).toContain("<section ref={hold}");
  });
  it("and the box that takes a store file down", () => {
    const src = read("components/diwan/MediaTakedown.tsx");
    expect(src).toContain("useSaveHold<HTMLElement>(busy)");
    expect(src).toContain("<section ref={hold}");
  });
});
