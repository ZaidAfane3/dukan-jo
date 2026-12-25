import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { shotProps } from "./ThemePreview";
import { themes } from "./themes";

describe("a theme's picture", () => {
  const shots = themes.flatMap((t) => (t.shot ? [t.shot] : []));

  it("has the day it was taken in every address, so a browser does not keep showing the earlier one", () => {
    expect(shots.length).toBeGreaterThan(20);
    for (const shot of shots) {
      const p = shotProps(shot, "100vw");
      const all = [p.src, ...(p.srcSet ?? "").split(", ").map((x) => x.split(" ")[0])];
      expect(all).toHaveLength(4);
      for (const url of all) {
        expect(url).toMatch(/^\/themes\/[a-z]+(\.w\d+)?\.webp\?v=\d{4}-\d\d-\d\d$/);
        expect(existsSync(path.join(process.cwd(), "public", url.split("?")[0])), url).toBe(true);
      }
    }
  });
});
