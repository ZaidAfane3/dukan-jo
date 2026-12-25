/* The designer's two-language rules (components/designer/translations.ts): an Arabic-only store edited from the English
   designer (each text's languages swapped for the boxes, and swapped back after), ready-made words kept as they are,
   and the «يحتاج ترجمة» / "Needs English" tags when only one language of a text changes. */
import { describe, expect, it } from "vitest";
import { defaultConfig, type Bi, type StorefrontConfig } from "../storefront/config";
import type { Draft } from "./panelParts";
import { arabicUpdate, arabicView, inView, markNeeds, needsTexts, oneSided, textsNow } from "./translations";

type Section = { id: string; type: string; settings: { title: Bi } };
const config = (title: Bi, more: Section[] = []) => ({ sections: [{ id: "t1", type: "text", settings: { title } }, ...more] }) as unknown as StorefrontConfig;
const sectionsOf = (c: StorefrontConfig) => (c as unknown as { sections: Section[] }).sections;
const draft = (title: Bi): Draft => ({ config: config(title), identity: { description: "وصف المتجر", descriptionEn: "Store description" } as Draft["identity"] });

/* one of the ready-made texts the designer ships: a text of Bastah's design with two different, written languages */
function readyText(): Bi {
  let found: Bi | null = null;
  const walk = (v: unknown) => {
    if (found || !v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (typeof o.en === "string" && typeof o.ar === "string" && o.en.trim() && o.ar.trim() && o.en !== o.ar && Object.keys(o).length === 2) found = { en: o.en, ar: o.ar };
    else Object.values(o).forEach(walk);
  };
  walk(defaultConfig);
  if (!found) throw new Error("no ready-made text in the default design");
  return found;
}

/** Runs one change through arabicUpdate, as the English designer of an Arabic-only store does */
function change(d: Draft, fn: (view: Draft) => Draft): Draft {
  let out = d;
  arabicUpdate((f) => {
    out = f(out);
  })(fn);
  return out;
}
const withTitle = (v: Draft, title: Bi): Draft => ({ ...v, config: { ...v.config, sections: [{ ...sectionsOf(v.config)[0], settings: { title } }, ...sectionsOf(v.config).slice(1)] } as unknown as StorefrontConfig });

describe("inView", () => {
  it("the same when the boxes write the designer's language, swapped otherwise", () => {
    expect(inView({ en: "Hi", ar: "أهلا" }, "en", "en")).toEqual({ en: "Hi", ar: "أهلا" });
    expect(inView({ en: "Hi", ar: "أهلا" }, "en", "ar")).toEqual({ en: "أهلا", ar: "Hi" });
    expect(inView({ en: "", ar: "" }, "ar", "en")).toEqual({ en: "", ar: "" });
  });
});

describe("arabicView / arabicUpdate (an Arabic-only store in the English designer)", () => {
  it("the boxes see each text swapped, and the store's description too", () => {
    const d = draft({ en: "Hello", ar: "مرحبا" });
    const v = arabicView(d);
    expect(sectionsOf(v.config)[0].settings.title).toEqual({ en: "مرحبا", ar: "Hello" });
    expect(v.identity).toMatchObject({ description: "Store description", descriptionEn: "وصف المتجر" });
    /* the same view for the same draft (no new objects on every redraw) */
    expect(arabicView(d)).toBe(v);
  });

  it("what he types in the English box goes into the Arabic of the store; the English stays", () => {
    const d = draft({ en: "Hello", ar: "مرحبا" });
    const out = change(d, (v) => withTitle(v, { ...sectionsOf(v.config)[0].settings.title, en: "أهلا وسهلا 🌸" }));
    expect(sectionsOf(out.config)[0].settings.title).toEqual({ en: "Hello", ar: "أهلا وسهلا 🌸" });
  });

  it("a change that changes nothing gives back the same draft", () => {
    const d = draft({ en: "Hello", ar: "مرحبا" });
    expect(change(d, (v) => v)).toBe(d);
  });

  it("a ready-made text written whole (a new block's sample) is kept as it is meant: English in English", () => {
    const ready = readyText();
    const d = draft({ en: "Hello", ar: "مرحبا" });
    const out = change(d, (v) => ({ ...v, config: { ...v.config, sections: [...sectionsOf(v.config), { id: "t2", type: "text", settings: { title: ready } }] } as unknown as StorefrontConfig }));
    expect(sectionsOf(out.config)[1].settings.title).toEqual(ready);
    expect(sectionsOf(out.config)[0].settings.title).toEqual({ en: "Hello", ar: "مرحبا" });
  });

  it("a new text typed in one box only lands in the Arabic", () => {
    const d = draft({ en: "Hello", ar: "مرحبا" });
    const out = change(d, (v) => ({ ...v, config: { ...v.config, sections: [...sectionsOf(v.config), { id: "t3", type: "text", settings: { title: { en: "عرض جديد", ar: "" } } }] } as unknown as StorefrontConfig }));
    expect(sectionsOf(out.config)[1].settings.title).toEqual({ en: "", ar: "عرض جديد" });
  });

  it("a block copied from the boxes goes back swapped like the original", () => {
    const d = draft({ en: "Hello", ar: "مرحبا" });
    const out = change(d, (v) => ({ ...v, config: { ...v.config, sections: [...sectionsOf(v.config), { id: "copy", type: "text", settings: { title: { ...sectionsOf(v.config)[0].settings.title } } }] } as unknown as StorefrontConfig }));
    expect(sectionsOf(out.config)[1].settings.title).toEqual({ en: "Hello", ar: "مرحبا" });
  });
});

describe("«يحتاج ترجمة» / Needs English tags", () => {
  it("the Arabic changed, the English was written: the English box is tagged until he writes it", () => {
    const before = config({ en: "Hello", ar: "مرحبا" });
    const after = markNeeds(before, config({ en: "Hello", ar: "أهلا" }));
    expect(after.needsLang?.en).toHaveLength(1);
    expect(after.needsLang?.ar).toBeUndefined();
    expect(needsTexts(after, "en").has(sectionsOf(after)[0].settings.title)).toBe(true);
    expect(needsTexts(after, "ar").size).toBe(0);
    /* he writes the English: the tag goes */
    const done = markNeeds(after, { ...config({ en: "Hi", ar: "أهلا" }), needsLang: after.needsLang });
    expect(done.needsLang).toBeUndefined();
  });

  it("no tag when the other language is empty, when both change, or when nothing changes", () => {
    const before = config({ en: "", ar: "مرحبا" });
    expect(markNeeds(before, config({ en: "", ar: "أهلا" })).needsLang).toBeUndefined();
    expect(markNeeds(config({ en: "a", ar: "ب" }), config({ en: "b", ar: "ت" })).needsLang).toBeUndefined();
    expect(markNeeds(before, before)).toBe(before);
  });

  it("a tag whose words changed in another way (a theme put on) no longer holds", () => {
    const tagged = markNeeds(config({ en: "Hello", ar: "مرحبا" }), config({ en: "Hello", ar: "أهلا" }));
    const other = { ...config({ en: "Welcome", ar: "أهلا" }), needsLang: tagged.needsLang };
    expect(needsTexts(other, "en").size).toBe(0);
  });

  it("oneSided counts the texts changed in one language only", () => {
    const start = textsNow(config({ en: "Hello", ar: "مرحبا" }));
    expect(oneSided(start, new Map(), config({ en: "Hello", ar: "أهلا" }))).toEqual({ en: 0, ar: 1 });
    expect(oneSided(textsNow(config({ en: "Hello", ar: "مرحبا" })), new Map(), config({ en: "Hi", ar: "أهلا" }))).toEqual({ en: 0, ar: 0 });
    expect(oneSided(new Map(), new Map(), { sections: [] })).toEqual({ en: 0, ar: 0 });
  });
});
