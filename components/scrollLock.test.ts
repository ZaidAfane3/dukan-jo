/* The page behind a window (scrollLock.ts): held while any window is open, free again once the last one closes. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { holdScroll } from "./scrollLock";

const style = { overflow: "" };
Object.assign(globalThis, { document: { body: { style } } });

beforeEach(() => void (style.overflow = ""));

describe("holdScroll", () => {
  it("one window: held, then as it was", () => {
    style.overflow = "clip";
    const free = holdScroll();
    expect(style.overflow).toBe("hidden");
    free();
    expect(style.overflow).toBe("clip");
  });
  it("two windows, whichever closes first: the page scrolls again after both", () => {
    for (const firstOpenedClosesFirst of [true, false]) {
      const a = holdScroll();
      const b = holdScroll();
      const [first, last] = firstOpenedClosesFirst ? [a, b] : [b, a];
      first();
      expect(style.overflow).toBe("hidden");
      last();
      expect(style.overflow).toBe("");
    }
  });
  it("a window let go of twice counts once", () => {
    const a = holdScroll();
    const b = holdScroll();
    a();
    a();
    expect(style.overflow).toBe("hidden");
    b();
    expect(style.overflow).toBe("");
  });
  it("no window holds the page by itself", () => {
    const own: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir, { withFileTypes: true })) {
        const at = join(dir, f.name);
        if (f.isDirectory()) walk(at);
        else if (/\.tsx?$/.test(f.name) && !/scrollLock/.test(f.name) && /body\.style\.overflow\s*=[^=]/.test(readFileSync(at, "utf8"))) own.push(at);
      }
    };
    walk(join(__dirname));
    walk(join(__dirname, "../app"));
    expect(own).toEqual([]);
  });
});
