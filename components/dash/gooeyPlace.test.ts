/* The gooey menu's panel trimmed to a short window settles after one pass (r1 PR #47: the account menu re-rendered
   without end while open, because the trimmed height was compared with the content's full height). */
import { describe, expect, it } from "vitest";
import { placeIn, refit } from "./gooeyPlace";

const view = { rtl: false, width: 1200, height: 607 };
const chip = { left: 900, right: 1100, top: 60, bottom: 100 };

describe("gooey panel place", () => {
  it("a panel taller than the room is trimmed to it, and measuring its content again changes nothing", () => {
    const first = placeIn(chip, 260, 540, "end", view);
    expect(first.height).toBe(487);
    /* the ResizeObserver measures the content again: still 540px, the panel stays where it is */
    expect(refit(first, placeIn(chip, 260, 540, "end", view))).toBeNull();
    /* the old check compared 487 with 540 and set a new place each pass */
    expect(Math.abs(first.height - 540)).toBeGreaterThanOrEqual(2);
  });

  it("content that really grows or shrinks moves the panel", () => {
    const first = placeIn(chip, 260, 300, "end", view);
    const grown = refit(first, placeIn(chip, 260, 360, "end", view));
    expect(grown?.height).toBe(360);
    expect(refit(first, placeIn(chip, 260, 301, "end", view))).toBeNull();
  });
});
