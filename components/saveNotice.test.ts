/* What no form can say itself (SaveNotice.tsx): which notes show after each thing said, and that each has its words and its
   way out. */
import { expect, it } from "vitest";
import { notesAfter, PLAN_ASK, words, type Shown } from "./SaveNotice";

type Said = Parameters<typeof notesAfter>[1];
/* each said a second after the one before, from 1000 */
const after = (...said: (Said | Said["what"])[]) => said.reduce<readonly Shown[]>((l, x, i) => notesAfter(l, typeof x === "string" ? { what: x } : x, (i + 1) * 1000), []);
const names = (l: readonly Shown[]) => l.map((x) => x.what);

it("each has its words in both languages, with no long dashes; what the plan held back has the way to ask", () => {
  expect(Object.keys(words.ar)).toEqual(Object.keys(words.en));
  for (const w of [...Object.values(words.ar), ...Object.values(words.en)]) expect(w).toMatch(/^[^\u2013\u2014]{4,}$/);
  expect(PLAN_ASK).toEqual({ "plan-next": "nextOrder", "plan-video": "backgroundVideo" });
});

it("two things his plan held back are both said, once each, also beside another reason", () => {
  expect(names(after("plan-next", "plan-video", { what: "theme-not-bought", theme: "7" }, "plan-next"))).toEqual(["plan-video", "theme-not-bought", "plan-next"]);
});

it("said again on a later press, it comes in again; twice in one press, once", () => {
  const first = after({ what: "not-ready", missing: ["pay"] });
  expect(notesAfter(first, { what: "not-ready", missing: ["pay"] }, 1500)[0].times).toBe(0);
  expect(notesAfter(first, { what: "not-ready", missing: ["setup"] }, 2500)).toEqual([{ what: "not-ready", missing: ["setup"], at: 2500, times: 1 }]);
});

it("a picture's limit never takes the place of what became of the background or the design", () => {
  expect(names(after("background-day", "media-day"))).toEqual(["background-day"]);
  expect(names(after("design-too-big", "media-full"))).toEqual(["design-too-big"]);
  expect(names(after("picture-gone", "media-full"))).toEqual(["picture-gone", "media-full"]);
});

it("the design is saved: what was said of it before goes, what was said during that Save or of something else stays", () => {
  const before = ["picture-gone", "plan-next", "not-ready", "media-day"] as const;
  expect(names(after(...before, "design-saved"))).toEqual(["picture-gone", "plan-next"]);
  expect(names(after(...before, "plan-video", { what: "design-saved", since: 4500 }))).toEqual(["picture-gone", "plan-next", "plan-video"]);
});
