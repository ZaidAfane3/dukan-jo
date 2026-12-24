/* His page changes in the designer, once a page he edited was changed elsewhere: "Save mine over it" names the pages as they
   are now, so the store takes it, with his words over theirs and the rest of theirs as it is. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InfoPage } from "../InfoPages";

let saved: InfoPage[] = [];
vi.mock("../infoPagesStore", () => ({ loadSaved: () => saved }));
const { changesOf, onNewestPages, pagesMade } = await import("./hisPages");
const { runDesignOp } = await import("../store/design");
const { readKind } = await import("../store/kinds");
const { defaultConfig } = await import("../storefront/config");
const { designFrom } = await import("../storefront/designFrom");
import type { DesignOp, DesignValues } from "../store/design";

const page = (id: number, en: string, ar: string): InfoPage => ({ id, type: 0, published: true, footer: false, title: { en, ar }, content: { en: "", ar: "" }, created: 5 });
const about = page(1, "About", "من نحن");
const titles = (list: InfoPage[]) => list.map((p) => [p.title.en, p.title.ar]);
const config = designFrom(defaultConfig);
/** His Save on the store with the pages saved now: they become what it makes of them */
function save(pages: InfoPage[]): string {
  const read = (k: "design" | "draft" | "themes" | "setup" | "pause") => readKind(k, null);
  const now = { design: { config }, draft: read("draft"), themes: read("themes"), setup: read("setup"), pause: read("pause"), pages: { list: saved, saved: true } } as unknown as DesignValues;
  const op: DesignOp = { op: "publish", kind: "design", id: "main", v: "", config, pages: changesOf(pages) };
  const r = runDesignOp(now, op, { now: 9, known: () => true, owns: () => true });
  if ("no" in r) return r.no;
  saved = r.next.pages?.list ?? saved;
  return "ok";
}
const edited = (d: { pages?: InfoPage[] }, change: (list: InfoPage[]) => InfoPage[]) => ({ pages: pagesMade(d, change(d.pages ?? saved)) });
const named = (en: string) => (list: InfoPage[]) => list.map((p) => (p.id === 1 ? { ...p, title: { ...p.title, en } } : p));

beforeEach(() => void (saved = [about, page(2, "Returns", "الإرجاع")]));

describe("a page he edited here was changed elsewhere", () => {
  it("his Save is refused once; over the newest pages it is kept, and so is an Undo step", () => {
    const step = edited({}, named("Our story"));
    const his = edited(step, named("Our shop"));
    saved = [{ ...about, title: { en: "Who we are", ar: "عن المتجر" } }, saved[1], page(3, "Added since", "جديدة")];
    expect(save(his.pages)).toBe("changed");
    const [stepNow, hisNow] = [onNewestPages(step), onNewestPages(his)];
    expect(save(hisNow.pages as InfoPage[])).toBe("ok");
    expect(titles(saved)).toEqual([["Our shop", "عن المتجر"], ["Returns", "الإرجاع"], ["Added since", "جديدة"]]);
    expect(titles(stepNow.pages as InfoPage[])[0]).toEqual(["Our story", "عن المتجر"]);
  });
  it("deleted there: his Save is refused once; over the newest pages the page comes back with his words", () => {
    const his = edited({}, named("Our shop"));
    saved = [saved[1]];
    expect(save(his.pages)).toBe("changed");
    expect(save(onNewestPages(his).pages as InfoPage[])).toBe("ok");
    expect(titles(saved)).toEqual([["Our shop", "من نحن"], ["Returns", "الإرجاع"]]);
  });
  it("nothing of his left (the same words there): no pages of his own", () => {
    const his = edited({}, named("Our shop"));
    saved = named("Our shop")(saved);
    expect(onNewestPages(his)).not.toHaveProperty("pages");
    const none = {};
    expect(onNewestPages(none)).toBe(none);
  });
});
