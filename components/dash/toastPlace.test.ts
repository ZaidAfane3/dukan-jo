/* The toast stack never sits on a button he may press next, and a resting mouse never holds it (Toast.tsx). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { choosePlace, mouseMoved, tookPlace, type Box } from "./toastPlace";

const box = (left: number, top: number, w: number, h: number): Box => ({ left, top, right: left + w, bottom: top + h });
const over = (a: Box, b: Box) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
const up = (b: Box, lift: number): Box => ({ ...b, top: b.top - lift, bottom: b.bottom - lift });

describe("where the toasts sit", () => {
  const wide = { end: box(1038, 814, 380, 64), start: box(280, 814, 380, 64) };
  it("their own corner, and the other one while a drawer's button is there", () => {
    expect(choosePlace("end", wide, [])).toEqual({ side: "end", lift: 0 });
    expect(choosePlace("end", wide, [box(1000, 830, 400, 44)])).toEqual({ side: "start", lift: 0 });
    expect(choosePlace("start", wide, [box(300, 830, 100, 44)])).toEqual({ side: "end", lift: 0 });
  });
  it("on a phone, above the drawer's buttons, and above the next ones it would then cover", () => {
    const phone = { end: box(16, 764, 358, 64), start: box(16, 764, 358, 64) };
    const buttons = [box(16, 780, 170, 44), box(200, 780, 174, 44), box(16, 690, 358, 44)];
    const p = choosePlace("end", phone, buttons);
    expect(p.lift).toBeGreaterThan(0);
    expect(buttons.filter((b) => over(up(phone.end, p.lift), b))).toEqual([]);
  });
  it("buttons all the way up: it stays on the screen", () => {
    const phone = { end: box(16, 764, 358, 64), start: box(16, 764, 358, 64) };
    const p = choosePlace("end", phone, Array.from({ length: 16 }, (_, i) => box(16, i * 52, 358, 44)));
    expect(up(phone.end, p.lift).top).toBeGreaterThanOrEqual(12);
  });
});

describe("the mouse and the toasts", () => {
  it("holds them only once it moved", () => {
    expect(mouseMoved(null, { x: 5, y: 5 })).toBe(false);
    expect(mouseMoved({ x: 5, y: 5 }, { x: 5, y: 5 })).toBe(false);
    expect(mouseMoved({ x: 5, y: 5 }, { x: 6, y: 5 })).toBe(true);
  });
  it("let go when the toast he pressed gives its place to a new one, not when an older one goes or a new one joins", () => {
    expect(tookPlace([1], [2])).toBe(true);
    expect(tookPlace([1, 2], [1, 3])).toBe(true);
    expect(tookPlace([1, 2], [2])).toBe(false);
    expect(tookPlace([1, 2], [1])).toBe(false);
    expect(tookPlace([1], [1, 2])).toBe(false);
    expect(tookPlace([], [1])).toBe(false);
  });
  it("the corner is chosen before the toast is painted, held or not", () => {
    const t = readFileSync(path.join(__dirname, "Toast.tsx"), "utf8");
    expect(t).toMatch(/useLayoutEffect\(\(\) => \{\s*if \(on\) choose\(\);/);
    expect(t).not.toContain("onMouseEnter");
  });
});
