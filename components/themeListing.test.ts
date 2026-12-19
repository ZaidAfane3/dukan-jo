/* A Diwan theme's id never takes one the code already reads as its own (review of PR #47, 19 Dec 2026): "bastah" is the
   default design (themes.ts findTheme), so a theme with it opened as the free default and could not be bought. */
import { describe, expect, it } from "vitest";
import { CODE_THEME_IDS, themeIdOk } from "./themeListing";

describe("themeIdOk", () => {
  it("refuses the code's themes and the default's other name", () => {
    for (const id of [...CODE_THEME_IDS, "bastah"]) expect(themeIdOk(id)).toBe(false);
  });
  it("takes a new name, and the next free one after bastah", () => {
    expect(themeIdOk("noir-blanc")).toBe(true);
    expect(themeIdOk("bastah-2")).toBe(true);
  });
  it("refuses saved designs' ids and bad shapes", () => {
    expect(themeIdOk("mine-1")).toBe(false);
    expect(themeIdOk("Bad Id")).toBe(false);
    expect(themeIdOk(3)).toBe(false);
  });
});
