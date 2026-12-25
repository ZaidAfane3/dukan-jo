import { describe, expect, it } from "vitest";
import { switchPageBg } from "./pageBg";
import { sanitizeDesign } from "../safeDesign";
import { defaultConfig, type StorefrontConfig } from "../storefront/config";

type Bg = StorefrontConfig["pageBackground"];
const file = (kind: Bg["kind"], name: string): Bg => ({ kind, media: "bg-abc1", name, size: 10, veil: 60 });
const saved = (pageBackground: Bg) => sanitizeDesign({ ...defaultConfig, pageBackground })!.pageBackground as Bg;

describe("the page background between its color and his file", () => {
  it("comes back as what it is, whatever the file is called, also after a save", () => {
    for (const bg of [file("video", "clip"), file("video", "clip.jpg"), file("image", "photo.mp4")]) {
      const color = saved(switchPageBg(bg, "color"));
      expect(color.kind).toBe("none");
      expect(color.media).toBe(bg.media);
      const back = switchPageBg(color, "file");
      expect(back.kind).toBe(bg.kind);
      expect(back.was).toBeUndefined();
    }
  });
  it("one saved before what it is was kept is told from its name, as before", () => {
    expect(switchPageBg(file("none", "clip.MP4"), "file").kind).toBe("video");
    expect(switchPageBg(file("none", "clip.webm"), "file").kind).toBe("video");
    expect(switchPageBg(file("none", "photo"), "file").kind).toBe("image");
  });
  it("nothing attached, or no change: the same", () => {
    const none = { ...file("none", ""), media: "" };
    expect(switchPageBg(none, "file")).toBe(none);
    expect(switchPageBg(none, "color")).toBe(none);
    const on = file("image", "a.jpg");
    expect(switchPageBg(on, "file")).toBe(on);
  });
});
