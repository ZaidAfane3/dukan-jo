import { describe, expect, it } from "vitest";
import { keptSteps, withKeptBackground } from "./heldVideo";

const none = { kind: "none" as const, media: "", name: "", size: 0, veil: 60 };
const photo = { ...none, kind: "image" as const, media: "/media/a", name: "a.jpg", size: 5 };
const video = { ...none, kind: "video" as const, media: "/media/v", name: "v.mp4", size: 9 };
/* as it was before it was sent: the copy in this browser */
const local = { ...video, media: "bg-v1" };
const d = (pageBackground: typeof none | typeof photo | typeof video, title: string) => ({ config: { pageBackground, title } });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const heal = (h: { past: ReturnType<typeof d>[]; cur: ReturnType<typeof d>; future: ReturnType<typeof d>[] }, kept = photo as typeof none | typeof photo) => keptSteps(h, (x) => withKeptBackground(x, video, kept), same);

describe("a background video his plan held back", () => {
  it("the store's background comes back, and his other changes stay", () => {
    expect(heal({ past: [d(photo, "a"), d(local, "a"), d(video, "a")], cur: d(video, "b"), future: [] })).toEqual({ past: [d(photo, "a")], cur: d(photo, "b"), future: [] });
  });
  it("a step that only put the video there goes, on both sides", () => {
    expect(heal({ past: [d(photo, "x"), d(photo, "a")], cur: d(video, "a"), future: [d(video, "c"), d(photo, "a")] })).toEqual({ past: [d(photo, "x")], cur: d(photo, "a"), future: [d(photo, "c")] });
  });
  it("another background picked meanwhile stays; the video never comes back with Undo", () => {
    const h = heal({ past: [d(none, "a"), d(video, "a")], cur: d(photo, "a"), future: [] }, none);
    expect(h).toEqual({ past: [d(none, "a")], cur: d(photo, "a"), future: [] });
  });
  it("another video, and steps it does not touch, are left as they are", () => {
    const other = { ...video, media: "/media/w", name: "w.mp4" };
    const h = { past: [d(other, "a"), d(other, "a")], cur: d(other, "b"), future: [] };
    const out = heal(h);
    expect(out).toEqual(h);
    expect(out.cur).toBe(h.cur);
  });
});
